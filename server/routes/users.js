import bcrypt from 'bcryptjs';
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

export const usersRouter = Router();
export const rolesRouter = Router();

/**
 * Every permission the app understands, grouped for the role editor.
 * The Settings group carries one entry per settings page.
 */
export const PERMISSION_GROUPS = [
  {
    group: 'Asset Inventory',
    items: [
      { key: 'assets.view', label: 'View assets' },
      { key: 'assets.manage', label: 'Create and edit assets' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { key: 'settings.branches', label: 'Manage Unit / Branch' },
      {
        key: 'settings.asset_categories',
        label: 'Manage Asset Category & Specs',
      },
      { key: 'settings.departments', label: 'Manage Departments' },
      { key: 'settings.locations', label: 'Manage Locations' },
      { key: 'users.manage', label: 'Manage Users & Role Access' },
    ],
  },
];

const USER_LIST_SQL = `
  SELECT u.id, u.name, u.email, u.phone, u.job_title, u.is_active,
         u.branch_id, u.role_id, u.last_login_at, u.created_at,
         r.name AS role_name, r.slug AS role_slug,
         b.name AS branch_name
  FROM users u
  LEFT JOIN roles r ON r.id = u.role_id
  LEFT JOIN branches b ON b.id = u.branch_id
`;

usersRouter.get(
  '/',
  requirePermission('users.manage'),
  asyncHandler(async (_req, res) => {
    res.json({ data: await query(`${USER_LIST_SQL} ORDER BY u.name ASC`) });
  }),
);

/** Lightweight list used to populate "assigned to" dropdowns. */
usersRouter.get(
  '/assignable',
  asyncHandler(async (_req, res) => {
    res.json({
      data: await query(
        'SELECT id, name, email FROM users WHERE is_active = 1 ORDER BY name ASC',
      ),
    });
  }),
);

usersRouter.post(
  '/',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const password = String(body.password || '');
    if (password.length < 8) {
      throw badRequest('Password must be at least 8 characters');
    }

    const result = await execute(
      `INSERT INTO users (name, email, password_hash, role_id, branch_id, phone, job_title, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        required(body.name, 'Name'),
        required(body.email, 'Email').toLowerCase(),
        await bcrypt.hash(password, 10),
        toId(body.role_id),
        toId(body.branch_id),
        nullable(body.phone),
        nullable(body.job_title),
        toBool(body.is_active ?? 1),
      ],
    );
    res.status(201).json({
      data: await queryOne(`${USER_LIST_SQL} WHERE u.id = ?`, [result.insertId]),
    });
  }),
);

usersRouter.put(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const id = req.params.id;

    const existing = await queryOne('SELECT id FROM users WHERE id = ?', [id]);
    if (!existing) throw notFound('User not found');

    await execute(
      `UPDATE users SET name = ?, email = ?, role_id = ?, branch_id = ?,
              phone = ?, job_title = ?, is_active = ?
        WHERE id = ?`,
      [
        required(body.name, 'Name'),
        required(body.email, 'Email').toLowerCase(),
        toId(body.role_id),
        toId(body.branch_id),
        nullable(body.phone),
        nullable(body.job_title),
        toBool(body.is_active ?? 1),
        id,
      ],
    );

    if (body.password) {
      if (String(body.password).length < 8) {
        throw badRequest('Password must be at least 8 characters');
      }
      await execute('UPDATE users SET password_hash = ? WHERE id = ?', [
        await bcrypt.hash(String(body.password), 10),
        id,
      ]);
    }

    res.json({ data: await queryOne(`${USER_LIST_SQL} WHERE u.id = ?`, [id]) });
  }),
);

usersRouter.delete(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    if (Number(req.params.id) === req.user.id) {
      throw badRequest('You cannot delete the account you are signed in with');
    }
    const result = await execute('DELETE FROM users WHERE id = ?', [
      req.params.id,
    ]);
    if (!result.affectedRows) throw notFound('User not found');
    res.json({ success: true });
  }),
);

/* ------------------------------ roles ------------------------------ */

rolesRouter.get(
  '/permissions',
  asyncHandler(async (_req, res) => {
    res.json({ data: PERMISSION_GROUPS });
  }),
);

rolesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT r.*, (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id) AS user_count
       FROM roles r ORDER BY r.name ASC`,
    );
    res.json({
      data: rows.map((row) => ({
        ...row,
        permissions: row.permissions ? JSON.parse(row.permissions) : [],
      })),
    });
  }),
);

const readRoleBody = (body) => {
  const name = required(body.name, 'Role name');
  const permissions = Array.isArray(body.permissions) ? body.permissions : [];
  return {
    name,
    slug: (body.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, ''),
    description: nullable(body.description),
    permissions: JSON.stringify(permissions),
  };
};

rolesRouter.post(
  '/',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const values = readRoleBody(req.body || {});
    const result = await execute(
      'INSERT INTO roles (name, slug, description, permissions) VALUES (?, ?, ?, ?)',
      [values.name, values.slug, values.description, values.permissions],
    );
    res.status(201).json({
      data: await queryOne('SELECT * FROM roles WHERE id = ?', [
        result.insertId,
      ]),
    });
  }),
);

rolesRouter.put(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const values = readRoleBody(req.body || {});
    const result = await execute(
      'UPDATE roles SET name = ?, slug = ?, description = ?, permissions = ? WHERE id = ?',
      [
        values.name,
        values.slug,
        values.description,
        values.permissions,
        req.params.id,
      ],
    );
    if (!result.affectedRows) throw notFound('Role not found');
    res.json({
      data: await queryOne('SELECT * FROM roles WHERE id = ?', [req.params.id]),
    });
  }),
);

rolesRouter.delete(
  '/:id',
  requirePermission('users.manage'),
  asyncHandler(async (req, res) => {
    const role = await queryOne('SELECT is_system FROM roles WHERE id = ?', [
      req.params.id,
    ]);
    if (!role) throw notFound('Role not found');
    if (role.is_system) throw badRequest('The system role cannot be deleted');

    await execute('DELETE FROM roles WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  }),
);
