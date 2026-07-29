import { Router } from 'express';
import {
  ASSET_CODE_TOKENS,
  DEFAULT_ASSET_CODE_FORMAT,
} from '../lib/asset-code.js';
import {
  applyBranchCodes,
  computeBranchCodes,
} from '../lib/asset-code-sync.js';
import { requirePermission } from '../lib/auth.js';
import { execute, query, queryOne, transaction } from '../lib/db.js';
import {
  asyncHandler,
  badRequest,
  notFound,
  nullable,
  required,
  toBool,
} from '../lib/http.js';

export const branchesRouter = Router();

const COLUMNS = [
  'code',
  'name',
  'phone',
  'logo_path',
  'address',
  'maps_link',
  'website',
  'primary_color',
  'secondary_color',
  'instagram_url',
  'facebook_url',
  'threads_url',
  'tiktok_url',
  'linkedin_url',
  'asset_code_format',
];

function readBody(body) {
  const values = {
    code: required(body.code, 'Branch code').toUpperCase(),
    name: required(body.name, 'Property name'),
    primary_color: body.primary_color || '#00D284',
    secondary_color: body.secondary_color || '#1E293B',
  };
  for (const column of COLUMNS) {
    if (!(column in values)) values[column] = nullable(body[column]);
  }
  values.is_active = toBool(body.is_active ?? 1);
  return values;
}

/**
 * The tokens the branch form offers, plus the default pattern. Served so the
 * form's help text and the server never drift apart.
 */
branchesRouter.get('/asset-code-tokens', (_req, res) => {
  res.json({
    data: { tokens: ASSET_CODE_TOKENS, default: DEFAULT_ASSET_CODE_FORMAT },
  });
});

/**
 * Rebuilds every asset code in this branch from its current format.
 *
 * The asset editor already re-syncs automatically when an asset moves unit,
 * department or category, so this button exists for the other trigger: the
 * format itself changing. Scanning is unaffected either way - a QR label
 * encodes /a/<qr_token>, not the code - but the code printed on existing
 * stickers becomes stale.
 *
 * POST with { dry_run: true } to get the before/after list without writing.
 */
branchesRouter.post(
  '/:id/asset-codes/resync',
  requirePermission('settings.branches'),
  asyncHandler(async (req, res) => {
    const branchId = req.params.id;
    const branch = await queryOne('SELECT id, asset_code_format FROM branches WHERE id = ?', [
      branchId,
    ]);
    if (!branch) throw notFound('Branch not found');
    if (!(branch.asset_code_format || '').trim()) {
      throw badRequest(
        'Set an asset code format for this unit before syncing its codes.',
      );
    }

    const result = await transaction(async (conn) => {
      const computed = await computeBranchCodes(conn, branchId);
      const changed = computed.changes.filter((change) => change.changed);

      if (req.body?.dry_run) {
        return {
          total: computed.changes.length,
          changed: changed.length,
          sample: changed.slice(0, 12),
        };
      }

      await applyBranchCodes(
        conn,
        branchId,
        computed.changes,
        computed.counters,
      );
      return { total: computed.changes.length, changed: changed.length };
    });

    res.json({ data: result });
  }),
);

branchesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT b.*,
              (SELECT COUNT(*) FROM assets a WHERE a.branch_id = b.id) AS asset_count
       FROM branches b
       ORDER BY b.name ASC`,
    );
    res.json({ data: rows });
  }),
);

branchesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const row = await queryOne('SELECT * FROM branches WHERE id = ?', [
      req.params.id,
    ]);
    if (!row) throw notFound('Branch not found');
    res.json({ data: row });
  }),
);

branchesRouter.post(
  '/',
  requirePermission('settings.branches'),
  asyncHandler(async (req, res) => {
    const values = readBody(req.body || {});
    const fields = Object.keys(values);
    const result = await execute(
      `INSERT INTO branches (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')}) RETURNING id`,
      Object.values(values),
    );
    const row = await queryOne('SELECT * FROM branches WHERE id = ?', [
      result.insertId,
    ]);
    res.status(201).json({ data: row });
  }),
);

branchesRouter.put(
  '/:id',
  requirePermission('settings.branches'),
  asyncHandler(async (req, res) => {
    const existing = await queryOne('SELECT id FROM branches WHERE id = ?', [
      req.params.id,
    ]);
    if (!existing) throw notFound('Branch not found');

    const values = readBody(req.body || {});
    const fields = Object.keys(values);
    await execute(
      `UPDATE branches SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`,
      [...Object.values(values), req.params.id],
    );
    const row = await queryOne('SELECT * FROM branches WHERE id = ?', [
      req.params.id,
    ]);
    res.json({ data: row });
  }),
);

branchesRouter.delete(
  '/:id',
  requirePermission('settings.branches'),
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM branches WHERE id = ?', [
      req.params.id,
    ]);
    if (!result.affectedRows) throw notFound('Branch not found');
    res.json({ success: true });
  }),
);

