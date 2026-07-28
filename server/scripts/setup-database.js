/**
 * Creates the database, applies db/schema.sql and inserts the single owner
 * account. Nothing else is inserted - every list in the app starts empty.
 *
 *   npm run setup            # keeps existing data, only adds what is missing
 *   npm run setup -- --fresh # drops and rebuilds every table
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_NAME = process.env.DB_NAME || 'ict_management';
const fresh = process.argv.includes('--fresh');

const connectionOptions = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true,
};

async function main() {
  const root = await mysql.createConnection(connectionOptions);
  await root.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await root.end();
  console.log(`✓ database "${DB_NAME}" ready`);

  const db = await mysql.createConnection({
    ...connectionOptions,
    database: DB_NAME,
  });

  const [tables] = await db.query('SHOW TABLES');
  if (tables.length && !fresh) {
    console.log(
      `• ${tables.length} table(s) already present - skipping schema (use --fresh to rebuild)`,
    );
  } else {
    const schema = await readFile(
      path.join(__dirname, '..', 'db', 'schema.sql'),
      'utf8',
    );
    await db.query(schema);
    console.log('✓ schema applied');
  }

  // Baseline role required for the owner account to sign in.
  await db.query(
    `INSERT INTO roles (name, slug, description, permissions, is_system)
     VALUES (?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE permissions = VALUES(permissions), is_system = 1`,
    [
      'Administrator',
      'administrator',
      'Full access to every module and setting',
      JSON.stringify(['*']),
    ],
  );
  const [[adminRole]] = await db.query(
    'SELECT id FROM roles WHERE slug = ? LIMIT 1',
    ['administrator'],
  );
  console.log('✓ Administrator role ready');

  const name = process.env.ADMIN_NAME || 'Administrator';
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in .env');
  }

  const hash = await bcrypt.hash(password, 10);
  const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [
    email,
  ]);

  if (existing.length) {
    await db.query(
      'UPDATE users SET name = ?, password_hash = ?, role_id = ?, is_active = 1 WHERE id = ?',
      [name, hash, adminRole.id, existing[0].id],
    );
    console.log(`✓ owner account updated: ${email}`);
  } else {
    await db.query(
      'INSERT INTO users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)',
      [name, email, hash, adminRole.id],
    );
    console.log(`✓ owner account created: ${email}`);
  }

  const [[counts]] = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM branches) AS branches,
       (SELECT COUNT(*) FROM asset_categories) AS categories,
       (SELECT COUNT(*) FROM assets) AS assets`,
  );
  console.log(
    `\nData: ${counts.branches} branches, ${counts.categories} categories, ${counts.assets} assets.`,
  );
  await db.end();
}

main().catch((error) => {
  console.error('\nSetup failed:', error.message);
  process.exit(1);
});
