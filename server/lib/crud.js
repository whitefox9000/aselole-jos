import { Router } from 'express';
import { requirePermission } from './auth.js';
import { execute, query, queryOne } from './db.js';
import { asyncHandler, notFound } from './http.js';

/**
 * Builds a REST router for a simple settings table.
 *
 * @param {object} options
 * @param {string} options.table       table name
 * @param {function} options.readBody  maps the request body to a column/value object
 * @param {string} options.orderBy     ORDER BY clause used by the list endpoint
 * @param {string} options.permission  permission required to write
 * @param {string} [options.listSql]   optional full SELECT for the list endpoint
 */
export function createCrudRouter({
  table,
  readBody,
  orderBy = 'id ASC',
  permission = 'settings.manage',
  listSql,
}) {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const rows = await query(
        listSql || `SELECT * FROM ${table} ORDER BY ${orderBy}`,
      );
      res.json({ data: rows });
    }),
  );

  router.post(
    '/',
    requirePermission(permission),
    asyncHandler(async (req, res) => {
      const values = await readBody(req.body || {});
      const fields = Object.keys(values);
      const result = await execute(
        `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${fields
          .map(() => '?')
          .join(', ')}) RETURNING id`,
        Object.values(values),
      );
      res.status(201).json({
        data: await queryOne(`SELECT * FROM ${table} WHERE id = ?`, [
          result.insertId,
        ]),
      });
    }),
  );

  router.put(
    '/:id',
    requirePermission(permission),
    asyncHandler(async (req, res) => {
      const existing = await queryOne(`SELECT id FROM ${table} WHERE id = ?`, [
        req.params.id,
      ]);
      if (!existing) throw notFound('Record not found');

      const values = await readBody(req.body || {}, req.params.id);
      const fields = Object.keys(values);
      await execute(
        `UPDATE ${table} SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
        [...Object.values(values), req.params.id],
      );
      res.json({
        data: await queryOne(`SELECT * FROM ${table} WHERE id = ?`, [
          req.params.id,
        ]),
      });
    }),
  );

  router.delete(
    '/:id',
    requirePermission(permission),
    asyncHandler(async (req, res) => {
      const result = await execute(`DELETE FROM ${table} WHERE id = ?`, [
        req.params.id,
      ]);
      if (!result.affectedRows) throw notFound('Record not found');
      res.json({ success: true });
    }),
  );

  return router;
}
