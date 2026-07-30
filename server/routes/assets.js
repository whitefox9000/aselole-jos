import crypto from 'node:crypto';
import { Router } from 'express';
import { renderAssetCode, shortCode } from '../lib/asset-code.js';
import { resyncBranch } from '../lib/asset-code-sync.js';
import {
  logRenumbers,
  recordMovement,
  snapshotAsset,
} from '../lib/asset-movement.js';
import { requirePermission } from '../lib/auth.js';
import { execute, query, queryOne, transaction } from '../lib/db.js';
import {
  asyncHandler,
  badRequest,
  notFound,
  nullable,
  required,
  toId,
} from '../lib/http.js';

export const assetsRouter = Router();

const STATUSES = ['available', 'in_use', 'maintenance', 'retired'];

const ASSET_SELECT = `
  SELECT a.*,
         b.name AS branch_name, b.code AS branch_code, b.logo_path AS branch_logo,
         c.name AS category_name, c.prefix AS category_prefix,
         od.name AS department_name, od.code AS department_code,
         d.name AS holder_department_name,
         loc.name AS location_name
  FROM assets a
  JOIN branches b ON b.id = a.branch_id
  JOIN asset_categories c ON c.id = a.category_id
  JOIN departments od ON od.id = a.department_id
  LEFT JOIN departments d ON d.id = a.holder_department_id
  LEFT JOIN locations loc ON loc.id = a.location_id
`;

/**
 * A location must belong to the unit the asset sits in - otherwise you get a
 * room from a different hotel. MySQL cannot express that as a foreign key, so
 * it is checked here. Returns the validated id (or null).
 */
async function resolveLocation(conn, locationId, branchId) {
  const id = toId(locationId);
  if (!id) return null;
  const [[row]] = await conn.execute(
    'SELECT branch_id FROM locations WHERE id = ?',
    [id],
  );
  if (!row) throw badRequest('That location does not exist');
  if (Number(row.branch_id) !== Number(branchId)) {
    throw badRequest('That location belongs to a different unit');
  }
  return id;
}

/**
 * Reserves the next running number for a branch + department + category. Runs
 * inside the caller's transaction and locks the counter row, so two people
 * adding an asset at the same moment cannot take the same number.
 */
async function reserveSequence(conn, branchId, departmentId, categoryId) {
  await conn.execute(
    `INSERT INTO asset_code_counters (branch_id, department_id, category_id, next_seq)
     VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE branch_id = branch_id`,
    [branchId, departmentId, categoryId],
  );
  const [[row]] = await conn.execute(
    `SELECT next_seq FROM asset_code_counters
      WHERE branch_id = ? AND department_id = ? AND category_id = ? FOR UPDATE`,
    [branchId, departmentId, categoryId],
  );
  await conn.execute(
    `UPDATE asset_code_counters SET next_seq = next_seq + 1
      WHERE branch_id = ? AND department_id = ? AND category_id = ?`,
    [branchId, departmentId, categoryId],
  );
  return row.next_seq;
}

/** Legacy fallback for branches with no template: PC-0007. */
async function nextCategoryTag(conn, category) {
  const prefix = (
    category.prefix ||
    category.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) ||
    'AST'
  ).toUpperCase();

  const [rows] = await conn.execute(
    `SELECT asset_tag FROM assets
      WHERE asset_tag LIKE ?
      ORDER BY LENGTH(asset_tag) DESC, asset_tag DESC LIMIT 1`,
    [`${prefix}-%`],
  );
  const lastNumber = rows.length
    ? Number(rows[0].asset_tag.split('-').pop()) || 0
    : 0;
  return `${prefix}-${String(lastNumber + 1).padStart(4, '0')}`;
}

/**
 * Builds the asset code from the owning branch's template, falling back to the
 * category-prefix scheme when the branch has none. Retries on collision, which
 * a template without {seq} can otherwise produce.
 */
async function generateAssetCode(conn, { branchId, departmentId, categoryId }) {
  const [[branch]] = await conn.execute(
    'SELECT code, name, asset_code_format FROM branches WHERE id = ?',
    [branchId],
  );
  if (!branch) throw badRequest('Unit / branch does not exist');

  const [[category]] = await conn.execute(
    'SELECT name, prefix FROM asset_categories WHERE id = ?',
    [categoryId],
  );
  if (!category) throw badRequest('Asset category does not exist');

  const format = (branch.asset_code_format || '').trim();
  if (!format) return nextCategoryTag(conn, category);

  const [[department]] = await conn.execute(
    'SELECT name, code FROM departments WHERE id = ?',
    [departmentId],
  );
  if (!department) throw badRequest('Owning department does not exist');

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const seq = await reserveSequence(conn, branchId, departmentId, categoryId);
    const code = renderAssetCode(format, {
      branch: shortCode(branch.code, branch.name),
      dept: shortCode(department.code, department.name),
      seq,
      category: shortCode(category.prefix, category.name, 2),
      date: new Date(),
    });

    const [taken] = await conn.execute(
      'SELECT id FROM assets WHERE asset_tag = ? LIMIT 1',
      [code],
    );
    if (!taken.length) return code;
  }

  throw badRequest(
    'Could not build a unique asset code. Add {seq} to this unit’s asset code format.',
  );
}

async function loadSpecs(assetId) {
  return query(
    `SELECT s.field_id, s.value, f.label, f.field_key, f.field_type, f.unit, f.options, f.sort_order
       FROM asset_specs s
       JOIN asset_spec_fields f ON f.id = s.field_id
      WHERE s.asset_id = ?
      ORDER BY f.sort_order ASC, f.id ASC`,
    [assetId],
  ).then((rows) =>
    rows.map((row) => ({
      ...row,
      options: row.options ? JSON.parse(row.options) : null,
    })),
  );
}

/** Persists the {field_id: value} map sent by the asset form. */
async function saveSpecs(conn, assetId, specs) {
  if (!specs || typeof specs !== 'object') return;

  const entries = Object.entries(specs);
  await conn.execute('DELETE FROM asset_specs WHERE asset_id = ?', [assetId]);

  for (const [fieldId, rawValue] of entries) {
    const value = rawValue === undefined || rawValue === null ? '' : String(rawValue);
    if (!value.trim()) continue;
    await conn.execute(
      'INSERT INTO asset_specs (asset_id, field_id, value) VALUES (?, ?, ?)',
      [assetId, Number(fieldId), value],
    );
  }
}

function readBody(body) {
  const status = body.status || 'available';
  if (!STATUSES.includes(status)) throw badRequest('Unknown asset status');

  const holderName = nullable(body.holder_name);
  if (status === 'in_use' && !holderName) {
    throw badRequest('Tell us who is using this asset');
  }

  const branchId = toId(body.branch_id);
  if (!branchId) throw badRequest('Unit / branch is required');

  const categoryId = toId(body.category_id);
  if (!categoryId) throw badRequest('Asset category is required');

  const departmentId = toId(body.department_id);
  if (!departmentId) throw badRequest('Owning department is required');

  return {
    name: required(body.name, 'Asset name'),
    branch_id: branchId,
    category_id: categoryId,
    department_id: departmentId,
    status,
    holder_name: status === 'in_use' ? holderName : null,
    holder_department_id:
      status === 'in_use' ? toId(body.holder_department_id) : null,
    brand: nullable(body.brand),
    model: nullable(body.model),
    serial_number: nullable(body.serial_number),
    // Validated against the branch inside the handler; raw id here.
    location_id: toId(body.location_id),
    purchase_date: nullable(body.purchase_date),
    purchase_cost: body.purchase_cost === '' ? null : nullable(body.purchase_cost),
    warranty_until: nullable(body.warranty_until),
    notes: nullable(body.notes),
  };
}

assetsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = [];
    const params = [];

    if (toId(req.query.branch_id)) {
      where.push('a.branch_id = ?');
      params.push(toId(req.query.branch_id));
    }
    if (toId(req.query.category_id)) {
      where.push('a.category_id = ?');
      params.push(toId(req.query.category_id));
    }
    if (req.query.status && STATUSES.includes(req.query.status)) {
      where.push('a.status = ?');
      params.push(req.query.status);
    }
    if (req.query.q) {
      where.push(
        '(a.name LIKE ? OR a.asset_tag LIKE ? OR a.serial_number LIKE ? OR a.brand LIKE ? OR a.model LIKE ? OR a.holder_name LIKE ?)',
      );
      const like = `%${req.query.q}%`;
      params.push(like, like, like, like, like, like);
    }

    const rows = await query(
      `${ASSET_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.created_at DESC`,
      params,
    );
    res.json({ data: rows });
  }),
);

assetsRouter.get(
  '/summary',
  asyncHandler(async (_req, res) => {
    const [row] = await query(
      `SELECT COUNT(*) AS total,
              SUM(status = 'available')   AS available,
              SUM(status = 'in_use')      AS in_use,
              SUM(status = 'maintenance') AS maintenance,
              SUM(status = 'retired')     AS retired
       FROM assets`,
    );
    res.json({ data: row });
  }),
);

assetsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const asset = await queryOne(`${ASSET_SELECT} WHERE a.id = ?`, [
      req.params.id,
    ]);
    if (!asset) throw notFound('Asset not found');

    res.json({ data: { ...asset, specs: await loadSpecs(asset.id) } });
  }),
);

assetsRouter.post(
  '/',
  requirePermission('assets.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const values = readBody(body);
    const manualTag = body.asset_tag?.trim()
      ? body.asset_tag.trim().toUpperCase()
      : null;

    const id = await transaction(async (conn) => {
      const locationId = await resolveLocation(
        conn,
        values.location_id,
        values.branch_id,
      );

      // Generated inside the transaction so the reserved number is rolled back
      // with the row if the insert fails.
      const assetTag =
        manualTag ??
        (await generateAssetCode(conn, {
          branchId: values.branch_id,
          departmentId: values.department_id,
          categoryId: values.category_id,
        }));

      const [result] = await conn.execute(
        `INSERT INTO assets
           (asset_tag, qr_token, name, branch_id, category_id, department_id, status,
            holder_name, holder_department_id, brand, model, serial_number, location_id,
            purchase_date, purchase_cost, warranty_until, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          assetTag,
          crypto.randomBytes(16).toString('hex'),
          values.name,
          values.branch_id,
          values.category_id,
          values.department_id,
          values.status,
          values.holder_name,
          values.holder_department_id,
          values.brand,
          values.model,
          values.serial_number,
          locationId,
          values.purchase_date,
          values.purchase_cost,
          values.warranty_until,
          values.notes,
        ],
      );
      await saveSpecs(conn, result.insertId, body.specs);

      // Seed the timeline so history has a starting point rather than beginning
      // at the first move.
      await recordMovement(conn, {
        assetId: result.insertId,
        kind: 'move',
        movedBy: req.user?.id ?? null,
        before: null,
        after: await snapshotAsset(conn, result.insertId),
        note: 'Registered',
      });
      return result.insertId;
    });

    const asset = await queryOne(`${ASSET_SELECT} WHERE a.id = ?`, [id]);
    res.status(201).json({ data: { ...asset, specs: await loadSpecs(id) } });
  }),
);

assetsRouter.put(
  '/:id',
  requirePermission('assets.manage'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const existing = await queryOne('SELECT * FROM assets WHERE id = ?', [id]);
    if (!existing) throw notFound('Asset not found');

    const body = req.body || {};
    const values = readBody(body);

    // The code is built from unit + department + category, so moving the asset
    // between any of them makes its old code wrong - and leaves a hole in the
    // group it came from.
    const branchChanged =
      Number(existing.branch_id) !== Number(values.branch_id);
    const regrouped =
      branchChanged ||
      Number(existing.department_id) !== Number(values.department_id) ||
      Number(existing.category_id) !== Number(values.category_id);
    const movedBy = req.user?.id ?? null;

    await transaction(async (conn) => {
      const before = await snapshotAsset(conn, id);
      const locationId = await resolveLocation(
        conn,
        values.location_id,
        values.branch_id,
      );

      await conn.execute(
        `UPDATE assets SET name = ?, branch_id = ?, category_id = ?, department_id = ?,
                status = ?, holder_name = ?, holder_department_id = ?, brand = ?, model = ?,
                serial_number = ?, location_id = ?, purchase_date = ?, purchase_cost = ?,
                warranty_until = ?, notes = ?
          WHERE id = ?`,
        [
          values.name,
          values.branch_id,
          values.category_id,
          values.department_id,
          values.status,
          values.holder_name,
          values.holder_department_id,
          values.brand,
          values.model,
          values.serial_number,
          locationId,
          values.purchase_date,
          values.purchase_cost,
          values.warranty_until,
          values.notes,
          id,
        ],
      );
      await saveSpecs(conn, id, body.specs);

      const renumbers = [];
      if (regrouped) {
        // Renumber both sides: the group it left closes its gap, the group it
        // joined takes it in creation order. Both branches when it moved unit.
        const branches = new Set([
          String(existing.branch_id),
          String(values.branch_id),
        ]);
        for (const affected of branches) {
          renumbers.push(...(await resyncBranch(conn, affected)));
        }
      }

      // An edit can also move an asset. Log it so the timeline is complete no
      // matter which dialog was used; the asset's own code change is captured
      // here, the others as renumbers.
      const after = await snapshotAsset(conn, id);
      const moved =
        branchChanged ||
        Number(existing.department_id) !== Number(values.department_id) ||
        String(existing.location_id ?? '') !== String(locationId ?? '') ||
        String(existing.holder_name ?? '') !== String(values.holder_name ?? '') ||
        existing.status !== values.status;
      if (moved) {
        await recordMovement(conn, {
          assetId: id,
          kind: branchChanged ? 'transfer' : 'move',
          movedBy,
          before,
          after,
          note: 'Edited',
        });
      }
      await logRenumbers(conn, {
        changes: renumbers,
        movedBy,
        excludeId: moved ? Number(id) : null,
      });
    });

    const asset = await queryOne(`${ASSET_SELECT} WHERE a.id = ?`, [id]);
    res.json({ data: { ...asset, specs: await loadSpecs(id) } });
  }),
);

assetsRouter.delete(
  '/:id',
  requirePermission('assets.manage'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne(
      'SELECT branch_id FROM assets WHERE id = ?',
      [req.params.id],
    );
    if (!existing) throw notFound('Asset not found');

    await transaction(async (conn) => {
      // The movement rows are removed with the asset (FK cascade), so nothing
      // to log for the deleted asset itself.
      await conn.execute('DELETE FROM assets WHERE id = ?', [req.params.id]);
      // Close the hole the deletion leaves, so each group stays 01, 02, 03,
      // and record why the survivors' codes changed.
      const renumbers = await resyncBranch(conn, existing.branch_id);
      await logRenumbers(conn, { changes: renumbers, movedBy: req.user?.id ?? null });
    });

    res.json({ success: true });
  }),
);

/**
 * Moves an asset: a new location, owning department, holder or status, and -
 * as a transfer - a new unit. Changing the unit or owning department re-issues
 * the code (the QR token is untouched, so old stickers still resolve), which
 * also renumbers the groups it left and joined. Every change is logged.
 */
assetsRouter.post(
  '/:id/move',
  requirePermission('assets.manage'),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const existing = await queryOne('SELECT * FROM assets WHERE id = ?', [id]);
    if (!existing) throw notFound('Asset not found');

    const body = req.body || {};
    const branchId = toId(body.branch_id) || Number(existing.branch_id);
    const departmentId =
      toId(body.department_id) || Number(existing.department_id);
    const status = body.status || existing.status;
    if (!STATUSES.includes(status)) throw badRequest('Unknown asset status');

    const holderName = status === 'in_use' ? nullable(body.holder_name) : null;
    if (status === 'in_use' && !holderName) {
      throw badRequest('Tell us who is using this asset');
    }
    const holderDeptId =
      status === 'in_use' ? toId(body.holder_department_id) : null;

    const isTransfer = branchId !== Number(existing.branch_id);
    const regrouped =
      isTransfer || departmentId !== Number(existing.department_id);

    const department = await queryOne('SELECT id FROM departments WHERE id = ?', [
      departmentId,
    ]);
    if (!department) throw badRequest('Owning department does not exist');
    if (isTransfer) {
      const branch = await queryOne('SELECT id FROM branches WHERE id = ?', [
        branchId,
      ]);
      if (!branch) throw badRequest('Unit / branch does not exist');
    }

    const movedBy = req.user?.id ?? null;
    const note = nullable(body.note);

    await transaction(async (conn) => {
      const before = await snapshotAsset(conn, id);
      // The location must belong to the unit the asset ends up in.
      const locationId = await resolveLocation(conn, body.location_id, branchId);

      await conn.execute(
        `UPDATE assets SET branch_id = ?, department_id = ?, location_id = ?,
                status = ?, holder_name = ?, holder_department_id = ?
          WHERE id = ?`,
        [branchId, departmentId, locationId, status, holderName, holderDeptId, id],
      );

      const renumbers = [];
      if (regrouped) {
        const affected = new Set([
          String(existing.branch_id),
          String(branchId),
        ]);
        for (const b of affected) {
          renumbers.push(...(await resyncBranch(conn, b)));
        }

        // A branch with no code format is not renumbered by resync, so a
        // transfer into one leaves the old branch's code behind. Give the
        // moved asset a fresh category-prefix tag in that case.
        const [[dest]] = await conn.execute(
          'SELECT asset_code_format FROM branches WHERE id = ?',
          [branchId],
        );
        if (!(dest?.asset_code_format || '').trim()) {
          const newTag = await generateAssetCode(conn, {
            branchId,
            departmentId,
            categoryId: existing.category_id,
          });
          await conn.execute('UPDATE assets SET asset_tag = ? WHERE id = ?', [
            newTag,
            id,
          ]);
        }
      }

      const after = await snapshotAsset(conn, id);
      await recordMovement(conn, {
        assetId: id,
        kind: isTransfer ? 'transfer' : 'move',
        movedBy,
        before,
        after,
        note,
      });
      await logRenumbers(conn, {
        changes: renumbers,
        movedBy,
        excludeId: Number(id),
      });
    });

    const asset = await queryOne(`${ASSET_SELECT} WHERE a.id = ?`, [id]);
    res.json({ data: { ...asset, specs: await loadSpecs(id) } });
  }),
);

/** The movement timeline for an asset, newest first. */
assetsRouter.get(
  '/:id/movements',
  asyncHandler(async (req, res) => {
    const asset = await queryOne('SELECT id FROM assets WHERE id = ?', [
      req.params.id,
    ]);
    if (!asset) throw notFound('Asset not found');

    const rows = await query(
      `SELECT m.*, u.name AS moved_by_name
         FROM asset_movements m
         LEFT JOIN users u ON u.id = m.moved_by
        WHERE m.asset_id = ?
        ORDER BY m.moved_at DESC, m.id DESC`,
      [req.params.id],
    );
    res.json({ data: rows });
  }),
);
