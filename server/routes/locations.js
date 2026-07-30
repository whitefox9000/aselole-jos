import { Router } from 'express';
import { requirePermission } from '../lib/auth.js';
import { execute, query, queryOne } from '../lib/db.js';
import {
  asyncHandler,
  badRequest,
  notFound,
  nullable,
  required,
  toBool,
  toId,
} from '../lib/http.js';

export const locationsRouter = Router();

const LIST_SQL = `
  SELECT l.*, b.name AS branch_name, b.code AS branch_code,
         (SELECT COUNT(*) FROM assets a WHERE a.location_id = l.id) AS asset_count
    FROM locations l
    JOIN branches b ON b.id = l.branch_id
`;

/**
 * Locations are scoped to a unit, so the list takes an optional `branch_id`.
 * The asset form asks for it that way - pick a unit, then its rooms - rather
 * than offering every location in the company.
 */
locationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const branchId = toId(req.query.branch_id);
    const rows = await query(
      `${LIST_SQL} ${branchId ? 'WHERE l.branch_id = ?' : ''}
       ORDER BY b.name ASC, l.sort_order ASC, l.name ASC`,
      branchId ? [branchId] : [],
    );
    res.json({ data: rows });
  }),
);

function readBody(body) {
  const branchId = toId(body.branch_id);
  if (!branchId) throw badRequest('Unit / branch is required');
  return {
    branch_id: branchId,
    name: required(body.name, 'Location name'),
    code: nullable(body.code),
    notes: nullable(body.notes),
    sort_order: Number(body.sort_order || 0),
    is_active: toBool(body.is_active ?? 1),
  };
}

locationsRouter.post(
  '/',
  requirePermission('settings.locations'),
  asyncHandler(async (req, res) => {
    const values = readBody(req.body || {});
    const branch = await queryOne('SELECT id FROM branches WHERE id = ?', [
      values.branch_id,
    ]);
    if (!branch) throw badRequest('Unit / branch does not exist');

    const fields = Object.keys(values);
    const result = await execute(
      `INSERT INTO locations (${fields.join(', ')}) VALUES (${fields
        .map(() => '?')
        .join(', ')})`,
      Object.values(values),
    );
    res.status(201).json({
      data: await queryOne(`${LIST_SQL} WHERE l.id = ?`, [result.insertId]),
    });
  }),
);

locationsRouter.put(
  '/:id',
  requirePermission('settings.locations'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne('SELECT id FROM locations WHERE id = ?', [
      req.params.id,
    ]);
    if (!existing) throw notFound('Location not found');

    const values = readBody(req.body || {});
    const fields = Object.keys(values);
    await execute(
      `UPDATE locations SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
      [...Object.values(values), req.params.id],
    );
    res.json({
      data: await queryOne(`${LIST_SQL} WHERE l.id = ?`, [req.params.id]),
    });
  }),
);

locationsRouter.delete(
  '/:id',
  requirePermission('settings.locations'),
  asyncHandler(async (req, res) => {
    // The asset FK is ON DELETE SET NULL: assets that sat here keep existing,
    // they just lose their location until moved somewhere else.
    const result = await execute('DELETE FROM locations WHERE id = ?', [
      req.params.id,
    ]);
    if (!result.affectedRows) throw notFound('Location not found');
    res.json({ success: true });
  }),
);
