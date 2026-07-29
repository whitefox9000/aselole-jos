/**
 * Copies a MySQL copy of the database into the PostgreSQL one in DATABASE_URL.
 *
 *   node scripts/mysql-to-postgres.mjs
 *
 * Source connection comes from MYSQL_* (falling back to the local Laragon
 * defaults), target from DATABASE_URL:
 *
 *   MYSQL_HOST=127.0.0.1  MYSQL_PORT=3306  MYSQL_USER=root
 *   MYSQL_PASSWORD=       MYSQL_DATABASE=ict_management
 *
 * For the production cut-over, export the live database from cPanel
 * (phpMyAdmin -> Export), import that .sql into a local MySQL database, point
 * MYSQL_DATABASE at it and run this.
 *
 * The target is emptied first, so the script is safe to re-run. Ids are
 * preserved - every foreign key, qr_token and printed asset code stays valid -
 * and the identity sequences are wound past the highest id afterwards.
 *
 * Requires mysql2, which is not a runtime dependency:
 *   npm install mysql2 --no-save
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { pool } from '../lib/db.js';

// Parents first: the foreign keys are enforced during the copy.
const TABLES = [
  'branches',
  'roles',
  'users',
  'departments',
  'asset_categories',
  'asset_spec_fields',
  'assets',
  'asset_specs',
  'asset_code_counters',
];

// asset_code_counters is the one table without a generated id column.
const IDENTITY_TABLES = TABLES.filter((table) => table !== 'asset_code_counters');

const source = await mysql.createConnection({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'ict_management',
  // Matches how the app read DATE columns, so they arrive as 'YYYY-MM-DD'.
  dateStrings: ['DATE'],
});

const client = await pool.connect();
try {
  await client.query('BEGIN');

  for (const table of [...TABLES].reverse()) {
    await client.query(`DELETE FROM ${table}`);
  }

  const summary = [];
  for (const table of TABLES) {
    const [rows] = await source.query(`SELECT * FROM \`${table}\``);
    if (rows.length) {
      const columns = Object.keys(rows[0]);
      const columnList = columns.map((column) => `"${column}"`).join(', ');
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');

      for (const row of rows) {
        await client.query(
          `INSERT INTO ${table} (${columnList}) VALUES (${placeholders})`,
          columns.map((column) => row[column]),
        );
      }
    }
    summary.push([table, rows.length]);
  }

  // Explicit ids leave the sequences at 1, so the next insert would collide.
  for (const table of IDENTITY_TABLES) {
    await client.query(
      `SELECT setval(
         pg_get_serial_sequence('${table}', 'id'),
         COALESCE((SELECT MAX(id) FROM ${table}), 0) + 1,
         false
       )`,
    );
  }

  await client.query('COMMIT');

  console.log('copied:');
  let total = 0;
  for (const [table, count] of summary) {
    total += count;
    console.log(`  ${table.padEnd(22)} ${count}`);
  }
  console.log(`\n${total} rows into ${process.env.DATABASE_URL ? 'DATABASE_URL' : 'the configured target'}.`);
} catch (error) {
  await client.query('ROLLBACK');
  console.error('\nMigration failed, nothing was written:', error.message);
  if (error.detail) console.error('  detail:', error.detail);
  process.exitCode = 1;
} finally {
  client.release();
  await source.end();
  await pool.end();
}
