import { Router } from 'express';
import { query, queryOne } from '../lib/db.js';
import { asyncHandler, notFound } from '../lib/http.js';

export const publicRouter = Router();

/**
 * Resolves the QR code printed on an asset label. No authentication:
 * scanning the sticker should immediately show the machine's specs.
 */
publicRouter.get(
  '/assets/:token',
  asyncHandler(async (req, res) => {
    const asset = await queryOne(
      `SELECT a.id, a.asset_tag, a.name, a.status, a.holder_name, a.brand, a.model,
              a.serial_number, a.location, a.purchase_date, a.warranty_until, a.notes,
              a.updated_at,
              b.name AS branch_name, b.code AS branch_code, b.logo_path AS branch_logo,
              b.primary_color, b.secondary_color, b.phone AS branch_phone,
              c.name AS category_name,
              d.name AS holder_department_name
         FROM assets a
         JOIN branches b ON b.id = a.branch_id
         JOIN asset_categories c ON c.id = a.category_id
         LEFT JOIN departments d ON d.id = a.holder_department_id
        WHERE a.qr_token = ?`,
      [req.params.token],
    );
    if (!asset) throw notFound('This QR code does not match any asset');

    const specs = await query(
      `SELECT f.label, f.unit, s.value
         FROM asset_specs s
         JOIN asset_spec_fields f ON f.id = s.field_id
        WHERE s.asset_id = ?
        ORDER BY f.sort_order ASC, f.id ASC`,
      [asset.id],
    );

    res.json({ data: { ...asset, specs } });
  }),
);
