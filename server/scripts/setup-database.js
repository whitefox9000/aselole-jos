/**
 * Applies db/schema.postgres.sql and inserts the single owner account.
 * Nothing else is inserted - every list in the app starts empty.
 *
 *   npm run setup            # keeps existing data, only adds what is missing
 *   npm run setup -- --fresh # drops and rebuilds every table
 *
 * Unlike the MySQL version this does not create the database: on Supabase the
 * `postgres` database already exists and cannot be created from a client.
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { execute, pool, query, queryOne } from '../lib/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fresh = process.argv.includes('--fresh');

async function main() {
  const [{ db, version }] = await query(
    'SELECT current_database() AS db, version() AS version',
  );
  console.log(`✓ connected to "${db}"`);
  console.log(`  ${version.split(',')[0]}`);

  const tables = await query(
    `SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename IN
        ('branches','roles','users','departments','asset_categories',
         'asset_spec_fields','assets','asset_specs','asset_code_counters')`,
  );

  if (tables.length && !fresh) {
    console.log(
      `• ${tables.length} table(s) already present - skipping schema (use --fresh to rebuild)`,
    );
  } else {
    const schema = await readFile(
      path.join(__dirname, '..', 'db', 'schema.postgres.sql'),
      'utf8',
    );
    // The file is a single script; node-postgres runs multi-statement text
    // fine as long as it carries no bind parameters.
    await pool.query(schema);
    console.log('✓ schema applied');
  }

  // Baseline role required for the owner account to sign in.
  await execute(
    `INSERT INTO roles (name, slug, description, permissions, is_system)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT (slug) DO UPDATE
       SET permissions = EXCLUDED.permissions, is_system = 1`,
    [
      'Administrator',
      'administrator',
      'Full access to every module and setting',
      JSON.stringify(['*']),
    ],
  );
  const adminRole = await queryOne(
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
  const existing = await queryOne('SELECT id FROM users WHERE email = ?', [
    email,
  ]);

  if (existing) {
    await execute(
      'UPDATE users SET name = ?, password_hash = ?, role_id = ?, is_active = 1 WHERE id = ?',
      [name, hash, adminRole.id, existing.id],
    );
    console.log(`✓ owner account updated: ${email}`);
  } else {
    await execute(
      'INSERT INTO users (name, email, password_hash, role_id, is_active) VALUES (?, ?, ?, ?, 1)',
      [name, email, hash, adminRole.id],
    );
    console.log(`✓ owner account created: ${email}`);
  }

  const [counts] = await query(
    `SELECT
       (SELECT COUNT(*) FROM branches) AS branches,
       (SELECT COUNT(*) FROM asset_categories) AS categories,
       (SELECT COUNT(*) FROM assets) AS assets`,
  );
  console.log(
    `\nData: ${counts.branches} branches, ${counts.categories} categories, ${counts.assets} assets.`,
  );
  await pool.end();
}

main().catch(async (error) => {
  console.error('\nSetup failed:', error.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
