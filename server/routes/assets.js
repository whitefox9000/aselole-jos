import crypto from 'node:crypto';
import { Router } from 'express';
import { renderAssetCode, shortCode } from '../lib/asset-code.js';
import { resyncBranch } from '../lib/asset-code-sync.js';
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
         d.name AS holder_department_name
  FROM assets a
  JOIN branches b ON b.id = a.branch_id
  JOIN asset_categories c ON c.id = a.category_id
  JOIN departments od ON od.id = a.department_id
  LEFT JOIN departments d ON d.id = a.holder_department_id
`;

/**
 * Reserves the next running number for a branch + department + category. Runs
 * inside the caller's transaction and locks the counter row, so two people
 * adding an asset at the same moment cannot take the same number.
 */
async function reserveSequence(conn, branchId, departmentId, categoryId) {
  await conn.execute(
    `INSERT INTO asset_code_counters (branch_id, department_id, category_id, next_seq)
     VALUES (?, ?, ?, 1)
     ON CONFLICT (branch_id, department_id, category_id) DO NOTHING`,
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
      WHERE asset_tag ILIKE ?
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
    location: nullable(body.location),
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
      // ILIKE, not LIKE: Postgres LIKE is case-sensitive where MySQL's default
      // collation was not, which would make the search stop finding "lenovo".
      where.push(
        '(a.name ILIKE ? OR a.asset_tag ILIKE ? OR a.serial_number ILIKE ? OR a.brand ILIKE ? OR a.model ILIKE ? OR a.holder_name ILIKE ?)',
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
      // Postgres has no boolean arithmetic, so SUM(status = '...') is a
      // filtered COUNT instead.
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'available')   AS available,
              COUNT(*) FILTER (WHERE status = 'in_use')      AS in_use,
              COUNT(*) FILTER (WHERE status = 'maintenance') AS maintenance,
              COUNT(*) FILTER (WHERE status = 'retired')     AS retired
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
            holder_name, holder_department_id, brand, model, serial_number, location,
            purchase_date, purchase_cost, warranty_until, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
          values.location,
          values.purchase_date,
          values.purchase_cost,
          values.warranty_until,
          values.notes,
        ],
      );
      await saveSpecs(conn, result.insertId, body.specs);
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
    const regrouped =
      Number(existing.branch_id) !== Number(values.branch_id) ||
      Number(existing.department_id) !== Number(values.department_id) ||
      Number(existing.category_id) !== Number(values.category_id);

    await transaction(async (conn) => {
      await conn.execute(
        `UPDATE assets SET name = ?, branch_id = ?, category_id = ?, department_id = ?,
                status = ?, holder_name = ?, holder_department_id = ?, brand = ?, model = ?,
                serial_number = ?, location = ?, purchase_date = ?, purchase_cost = ?,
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
          values.location,
          values.purchase_date,
          values.purchase_cost,
          values.warranty_until,
          values.notes,
          id,
        ],
      );
      await saveSpecs(conn, id, body.specs);

      if (regrouped) {
        // Renumber both sides: the group it left closes its gap, the group it
        // joined takes it in creation order. Both branches when it moved unit.
        const branches = new Set([
          String(existing.branch_id),
          String(values.branch_id),
        ]);
        for (const affected of branches) {
          await resyncBranch(conn, affected);
        }
      }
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
      await conn.execute('DELETE FROM assets WHERE id = ?', [req.params.id]);
      // Close the hole the deletion leaves, so each group stays 01, 02, 03.
      await resyncBranch(conn, existing.branch_id);
    });

    res.json({ success: true });
  }),
);
