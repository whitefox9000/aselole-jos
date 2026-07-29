import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { authenticate } from './lib/auth.js';
import { pool } from './lib/db.js';
import { translateDbError } from './lib/http.js';
import { assetCategoriesRouter } from './routes/asset-categories.js';
import { assetsRouter } from './routes/assets.js';
import { authRouter } from './routes/auth.js';
import { branchesRouter } from './routes/branches.js';
import { publicRouter } from './routes/public.js';
import { departmentsRouter } from './routes/settings.js';
import { UPLOAD_DIR, uploadsRouter } from './routes/uploads.js';
import { rolesRouter, usersRouter } from './routes/users.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 5100);
const isProduction = process.env.NODE_ENV === 'production';

// Refuse to boot in production with the development secret still in place.
const DEV_SECRET = 'ict-management-local-dev-secret-change-me';
if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEV_SECRET)) {
  console.error(
    'JWT_SECRET is missing or still the development default. Set a unique value before starting in production.',
  );
  process.exit(1);
}

// Behind cPanel/Passenger or any reverse proxy, trust the forwarded headers so
// rate limiting sees real client IPs.
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false, // the SPA loads its own inline styles
    // Branch logos are served from here and may be embedded elsewhere.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(compression());

const origins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Same-origin deployments need no CORS at all; only open up when asked to.
if (origins.length) {
  app.use(cors({ origin: origins, credentials: true }));
} else if (!isProduction) {
  app.use(cors({ origin: true, credentials: true }));
}

app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

/**
 * Written by build-deploy.mjs. Reported by /api/health so it is obvious whether
 * an upload actually replaced what is running.
 */
let BUILD = 'dev';
try {
  BUILD = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'build-info.json'), 'utf8'),
  ).builtAt;
} catch {
  /* running from source */
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', build: BUILD });
  } catch (error) {
    // A failed TCP connect arrives as an AggregateError whose own message is
    // empty, so report the code and the underlying errors too - otherwise the
    // response is `{"database":""}` and says nothing.
    const causes = Array.isArray(error.errors)
      ? error.errors.map((e) => `${e.code || e.name}: ${e.message}`)
      : undefined;
    res.status(503).json({
      status: 'error',
      build: BUILD,
      database: error.message || error.code || error.name || 'connection failed',
      code: error.code,
      host: error.address || error.hostname,
      port: error.port,
      causes,
    });
  }
});

// Public endpoints (QR label scanning).
app.use('/api/public', publicRouter);

// Sign-in is the one unauthenticated write, so it gets its own throttle.
app.use(
  '/api/auth/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many sign-in attempts. Try again in 15 minutes.' },
  }),
);
app.use('/api/auth', authRouter);

// Everything below requires a signed-in user.
app.use('/api', authenticate);
app.use('/api/assets', assetsRouter);
app.use('/api/branches', branchesRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/asset-categories', assetCategoriesRouter);
app.use('/api/users', usersRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/uploads', uploadsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Endpoint not found' });
});

/**
 * In production the built front end is dropped into ./client and served from
 * here, so the whole app lives on one origin (no CORS, no second subdomain).
 */
const CLIENT_DIR = process.env.CLIENT_DIR
  ? path.resolve(__dirname, process.env.CLIENT_DIR)
  : path.join(__dirname, 'client');

if (fs.existsSync(path.join(CLIENT_DIR, 'index.html'))) {
  app.use(express.static(CLIENT_DIR, { index: false, maxAge: '1h' }));

  // Client-side routes (/assets, /settings/..., /a/<qr-token>) resolve to the SPA.
  app.get('*', (_req, res) => {
    res.sendFile(path.join(CLIENT_DIR, 'index.html'));
  });
  console.log(`Serving the front end from ${CLIENT_DIR}`);
} else {
  app.use((_req, res) => {
    res.status(404).json({ message: 'Not found' });
  });
}

// eslint-disable-next-line no-unused-vars
app.use((error, _req, res, _next) => {
  const translated = translateDbError(error);
  const status = translated.status || 500;
  if (status >= 500) console.error(translated);
  res.status(status).json({
    message: translated.message || 'Something went wrong',
    details: translated.details,
  });
});

app.listen(PORT, () => {
  console.log(`ICT Management API listening on http://localhost:${PORT}`);
});
