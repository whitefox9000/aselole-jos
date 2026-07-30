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
              a.serial_number, a.purchase_date, a.warranty_until, a.notes,
              a.updated_at,
              b.name AS branch_name, b.code AS branch_code, b.logo_path AS branch_logo,
              b.primary_color, b.secondary_color, b.phone AS branch_phone,
              c.name AS category_name,
              od.name AS department_name,
              d.name AS holder_department_name,
              loc.name AS location_name
         FROM assets a
         JOIN branches b ON b.id = a.branch_id
         JOIN asset_categories c ON c.id = a.category_id
         JOIN departments od ON od.id = a.department_id
         LEFT JOIN departments d ON d.id = a.holder_department_id
         LEFT JOIN locations loc ON loc.id = a.location_id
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

    // The movement timeline is what makes an old sticker still useful: the code
    // may have been re-issued, but scanning it shows where the asset has been.
    // moved_by (which staff member did it) is operational metadata and stays
    // out of the public view.
    const movements = await query(
      `SELECT kind, moved_at, note,
              from_asset_tag, to_asset_tag,
              from_location_name, to_location_name,
              from_department_name, to_department_name,
              from_branch_name, to_branch_name,
              from_holder_name, to_holder_name,
              from_status, to_status
         FROM asset_movements
        WHERE asset_id = ?
        ORDER BY moved_at DESC, id DESC
        LIMIT 20`,
      [asset.id],
    );

    res.json({ data: { ...asset, specs, movements } });
  }),
);
