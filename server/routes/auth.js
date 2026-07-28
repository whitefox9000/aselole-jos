import bcrypt from 'bcryptjs';
import { Router } from 'express';
import {
  authenticate,
  findUserByEmail,
  findUserById,
  publicUser,
  signToken,
} from '../lib/auth.js';
import { execute, queryOne } from '../lib/db.js';
import { asyncHandler, badRequest, nullable, unauthorized } from '../lib/http.js';

export const authRouter = Router();

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      throw badRequest('Email and password are required');
    }

    const row = await findUserByEmail(email);
    if (!row) throw unauthorized('Email or password is incorrect');

    const secret = await queryOne(
      'SELECT password_hash FROM users WHERE id = ?',
      [row.id],
    );
    const matches = await bcrypt.compare(password, secret.password_hash);
    if (!matches) throw unauthorized('Email or password is incorrect');
    if (!row.is_active) throw unauthorized('This account has been deactivated');

    await execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [
      row.id,
    ]);

    res.json({
      access_token: signToken(row),
      user: publicUser(await findUserById(row.id)),
    });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  }),
);

authRouter.patch(
  '/profile',
  authenticate,
  asyncHandler(async (req, res) => {
    const { name, phone, job_title } = req.body || {};
    await execute(
      `UPDATE users SET name = COALESCE(?, name), phone = ?, job_title = ? WHERE id = ?`,
      [nullable(name), nullable(phone), nullable(job_title), req.user.id],
    );
    res.json({ user: publicUser(await findUserById(req.user.id)) });
  }),
);

authRouter.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    const current = String(req.body?.current_password || '');
    const next = String(req.body?.new_password || '');

    if (next.length < 8) {
      throw badRequest('The new password must be at least 8 characters');
    }

    const secret = await queryOne(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.user.id],
    );
    const matches = await bcrypt.compare(current, secret.password_hash);
    if (!matches) throw badRequest('Your current password is incorrect');

    await execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      await bcrypt.hash(next, 10),
      req.user.id,
    ]);
    res.json({ success: true });
  }),
);
