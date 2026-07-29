import { Router } from 'express';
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

export const assetCategoriesRouter = Router();

const FIELD_TYPES = ['text', 'number', 'select', 'date', 'textarea'];

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);

const parseOptions = (value) => {
  if (!value) return null;
  const list = Array.isArray(value)
    ? value
    : String(value)
        .split(/\r?\n|,/)
        .map((entry) => entry.trim());
  const cleaned = list.filter(Boolean);
  return cleaned.length ? JSON.stringify(cleaned) : null;
};

/** Categories with their spec field definitions nested. */
assetCategoriesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const categories = await query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM assets a WHERE a.category_id = c.id) AS asset_count
       FROM asset_categories c
       ORDER BY c.sort_order ASC, c.name ASC`,
    );
    const fields = await query(
      'SELECT * FROM asset_spec_fields ORDER BY sort_order ASC, id ASC',
    );
    res.json({
      data: categories.map((category) => ({
        ...category,
        fields: fields
          .filter((field) => field.category_id === category.id)
          .map((field) => ({
            ...field,
            options: field.options ? JSON.parse(field.options) : null,
          })),
      })),
    });
  }),
);

/**
 * Duplicates one category's spec sheet onto another, so a new Workstation can
 * start from the Notebook fields instead of being typed out again.
 */
async function copySpecFields(conn, sourceId, targetId) {
  const [fields] = await conn.execute(
    `SELECT label, field_key, field_type, options, unit, is_required, sort_order
       FROM asset_spec_fields WHERE category_id = ?
      ORDER BY sort_order ASC, id ASC`,
    [sourceId],
  );

  for (const [index, field] of fields.entries()) {
    await conn.execute(
      `INSERT INTO asset_spec_fields
         (category_id, label, field_key, field_type, options, unit, is_required, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        targetId,
        field.label,
        field.field_key,
        field.field_type,
        field.options,
        field.unit,
        field.is_required,
        index + 1,
      ],
    );
  }
  return fields.length;
}

assetCategoriesRouter.post(
  '/',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const name = required(body.name, 'Category name');
    const prefix = nullable(body.prefix ? String(body.prefix).toUpperCase() : null);
    const sortOrder = Number(body.sort_order || 0);
    const isActive = toBool(body.is_active ?? 1);

    const copyFrom = body.copy_fields_from
      ? Number(body.copy_fields_from)
      : null;
    if (copyFrom) {
      const source = await queryOne(
        'SELECT id FROM asset_categories WHERE id = ?',
        [copyFrom],
      );
      if (!source) throw badRequest('The category to copy from does not exist');
    }

    const id = await transaction(async (conn) => {
      const [result] = await conn.execute(
        `INSERT INTO asset_categories (name, prefix, sort_order, is_active)
         VALUES (?, ?, ?, ?) RETURNING id`,
        [name, prefix, sortOrder, isActive],
      );
      if (copyFrom) await copySpecFields(conn, copyFrom, result.insertId);
      return result.insertId;
    });

    res.status(201).json({
      data: await queryOne('SELECT * FROM asset_categories WHERE id = ?', [id]),
    });
  }),
);

/** Appends another category's spec fields to an existing category. */
assetCategoriesRouter.post(
  '/:id/fields/copy',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const targetId = Number(req.params.id);
    const sourceId = Number(req.body?.source_id);
    if (!sourceId) throw badRequest('Pick a category to copy from');
    if (sourceId === targetId) {
      throw badRequest('Pick a different category to copy from');
    }

    for (const id of [targetId, sourceId]) {
      const found = await queryOne(
        'SELECT id FROM asset_categories WHERE id = ?',
        [id],
      );
      if (!found) throw notFound('Category not found');
    }

    // Skip anything already on the target, so copying twice is harmless.
    const existing = await query(
      'SELECT field_key FROM asset_spec_fields WHERE category_id = ?',
      [targetId],
    );
    const taken = new Set(existing.map((row) => row.field_key));

    const source = await query(
      `SELECT label, field_key, field_type, options, unit, is_required
         FROM asset_spec_fields WHERE category_id = ?
        ORDER BY sort_order ASC, id ASC`,
      [sourceId],
    );
    const incoming = source.filter((field) => !taken.has(field.field_key));

    const [{ next_order: nextOrder }] = await query(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM asset_spec_fields WHERE category_id = ?',
      [targetId],
    );

    await transaction(async (conn) => {
      for (const [index, field] of incoming.entries()) {
        await conn.execute(
          `INSERT INTO asset_spec_fields
             (category_id, label, field_key, field_type, options, unit, is_required, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetId,
            field.label,
            field.field_key,
            field.field_type,
            field.options,
            field.unit,
            field.is_required,
            nextOrder + index,
          ],
        );
      }
    });

    res.json({
      data: { copied: incoming.length, skipped: source.length - incoming.length },
    });
  }),
);

assetCategoriesRouter.put(
  '/:id',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const result = await execute(
      'UPDATE asset_categories SET name = ?, prefix = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [
        required(body.name, 'Category name'),
        nullable(body.prefix ? String(body.prefix).toUpperCase() : null),
        Number(body.sort_order || 0),
        toBool(body.is_active ?? 1),
        req.params.id,
      ],
    );
    if (!result.affectedRows) throw notFound('Category not found');
    res.json({
      data: await queryOne('SELECT * FROM asset_categories WHERE id = ?', [
        req.params.id,
      ]),
    });
  }),
);

assetCategoriesRouter.delete(
  '/:id',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM asset_categories WHERE id = ?', [
      req.params.id,
    ]);
    if (!result.affectedRows) throw notFound('Category not found');
    res.json({ success: true });
  }),
);

/* ---------------- hardware spec field definitions ---------------- */

assetCategoriesRouter.post(
  '/:id/fields',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const category = await queryOne(
      'SELECT id FROM asset_categories WHERE id = ?',
      [req.params.id],
    );
    if (!category) throw notFound('Category not found');

    const body = req.body || {};
    const label = required(body.label, 'Field label');
    const fieldType = body.field_type || 'text';
    if (!FIELD_TYPES.includes(fieldType)) {
      throw badRequest(`Field type must be one of: ${FIELD_TYPES.join(', ')}`);
    }

    // New fields land at the bottom of the category's spec sheet.
    const [{ next_order: nextOrder }] = await query(
      'SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM asset_spec_fields WHERE category_id = ?',
      [req.params.id],
    );

    const result = await execute(
      `INSERT INTO asset_spec_fields
         (category_id, label, field_key, field_type, options, unit, is_required, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [
        req.params.id,
        label,
        slugify(body.field_key || label),
        fieldType,
        fieldType === 'select' ? parseOptions(body.options) : null,
        nullable(body.unit),
        toBool(body.is_required),
        Number(body.sort_order) || nextOrder,
      ],
    );
    res.status(201).json({
      data: await queryOne('SELECT * FROM asset_spec_fields WHERE id = ?', [
        result.insertId,
      ]),
    });
  }),
);

/** Persists a drag-and-drop reorder of a category's spec fields. */
assetCategoriesRouter.patch(
  '/:id/fields/order',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number) : [];
    if (!ids.length || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw badRequest('Send the field ids in their new order');
    }

    const existing = await query(
      'SELECT id FROM asset_spec_fields WHERE category_id = ?',
      [req.params.id],
    );
    const owned = new Set(existing.map((row) => row.id));
    if (ids.length !== owned.size || ids.some((id) => !owned.has(id))) {
      throw badRequest('The order must list every field of this category once');
    }

    await transaction(async (conn) => {
      for (const [index, id] of ids.entries()) {
        await conn.execute(
          'UPDATE asset_spec_fields SET sort_order = ? WHERE id = ? AND category_id = ?',
          [index + 1, id, req.params.id],
        );
      }
    });

    res.json({ success: true });
  }),
);

assetCategoriesRouter.put(
  '/fields/:fieldId',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const label = required(body.label, 'Field label');
    const fieldType = body.field_type || 'text';
    if (!FIELD_TYPES.includes(fieldType)) {
      throw badRequest(`Field type must be one of: ${FIELD_TYPES.join(', ')}`);
    }

    const result = await execute(
      `UPDATE asset_spec_fields
          SET label = ?, field_key = ?, field_type = ?, options = ?, unit = ?,
              is_required = ?, sort_order = COALESCE(?, sort_order)
        WHERE id = ?`,
      [
        label,
        slugify(body.field_key || label),
        fieldType,
        fieldType === 'select' ? parseOptions(body.options) : null,
        nullable(body.unit),
        toBool(body.is_required),
        // Editing a field must not disturb the order it was dragged into.
        body.sort_order === undefined ? null : Number(body.sort_order),
        req.params.fieldId,
      ],
    );
    if (!result.affectedRows) throw notFound('Field not found');
    res.json({
      data: await queryOne('SELECT * FROM asset_spec_fields WHERE id = ?', [
        req.params.fieldId,
      ]),
    });
  }),
);

assetCategoriesRouter.delete(
  '/fields/:fieldId',
  requirePermission('settings.asset_categories'),
  asyncHandler(async (req, res) => {
    const result = await execute('DELETE FROM asset_spec_fields WHERE id = ?', [
      req.params.fieldId,
    ]);
    if (!result.affectedRows) throw notFound('Field not found');
    res.json({ success: true });
  }),
);

