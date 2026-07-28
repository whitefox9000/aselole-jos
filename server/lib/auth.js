import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { queryOne } from './db.js';
import { forbidden, unauthorized } from './http.js';

const SECRET = process.env.JWT_SECRET || 'change-me';
const EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, email: user.email }, SECRET, {
    expiresIn: EXPIRES_IN,
  });

const USER_SELECT = `
  SELECT u.id, u.name, u.email, u.phone, u.job_title, u.avatar_path,
         u.is_active, u.branch_id, u.role_id, u.last_login_at, u.created_at,
         r.name AS role_name, r.slug AS role_slug, r.permissions AS role_permissions,
         b.name AS branch_name
  FROM users u
  LEFT JOIN roles r ON r.id = u.role_id
  LEFT JOIN branches b ON b.id = u.branch_id
`;

export async function findUserById(id) {
  return queryOne(`${USER_SELECT} WHERE u.id = ?`, [id]);
}

export async function findUserByEmail(email) {
  return queryOne(`${USER_SELECT} WHERE u.email = ?`, [email]);
}

export function parsePermissions(role_permissions) {
  if (!role_permissions) return [];
  try {
    const parsed =
      typeof role_permissions === 'string'
        ? JSON.parse(role_permissions)
        : role_permissions;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Shapes a DB user row into the payload the frontend consumes. */
export function publicUser(row) {
  if (!row) return null;
  const permissions = parsePermissions(row.role_permissions);
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    job_title: row.job_title,
    avatar_path: row.avatar_path,
    is_active: !!row.is_active,
    branch_id: row.branch_id,
    branch_name: row.branch_name,
    role_id: row.role_id,
    role_name: row.role_name,
    role_slug: row.role_slug,
    permissions,
    is_admin: permissions.includes('*'),
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  };
}

export function hasPermission(user, permission) {
  if (!user) return false;
  return user.permissions.includes('*') || user.permissions.includes(permission);
}

/** Express middleware: requires a valid bearer token. */
export async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, SECRET);
    } catch {
      throw unauthorized('Session expired, please sign in again');
    }

    const row = await findUserById(payload.sub);
    if (!row) throw unauthorized('Account no longer exists');
    if (!row.is_active) throw forbidden('This account has been deactivated');

    req.user = publicUser(row);
    next();
  } catch (error) {
    next(error);
  }
}

/** Express middleware factory: requires one of the given permissions. */
export const requirePermission =
  (...permissions) =>
  (req, _res, next) => {
    const allowed = permissions.some((p) => hasPermission(req.user, p));
    if (!allowed) {
      return next(forbidden('You do not have access to this action'));
    }
    next();
  };
