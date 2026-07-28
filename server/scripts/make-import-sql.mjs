/**
 * Produces a single .sql file that phpMyAdmin can import: the full schema plus
 * the Administrator role and the owner account. For hosts where neither a
 * terminal nor a "Run JS script" button is available.
 *
 *   node scripts/make-import-sql.mjs "<admin password>" [output.sql]
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/make-import-sql.mjs "<admin password>"');
  process.exit(1);
}

const output = process.argv[3]
  ? path.resolve(process.argv[3])
  : path.join(__dirname, '..', '..', 'production-setup.sql');

const name = process.env.ADMIN_NAME || 'IT Administrator';
const email = process.env.ADMIN_EMAIL || 'it@sofiayogya.com';

const schema = await readFile(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
const hash = await bcrypt.hash(password, 10);
const escape = (value) => value.replace(/'/g, "''");

await writeFile(
  output,
  `${schema}
-- -------------------------------------------------------------
--  Administrator role + owner account
-- -------------------------------------------------------------
INSERT INTO roles (name, slug, description, permissions, is_system)
VALUES ('Administrator', 'administrator', 'Full access to every module and setting', '["*"]', 1)
ON DUPLICATE KEY UPDATE permissions = VALUES(permissions), is_system = 1;

INSERT INTO users (name, email, password_hash, role_id, is_active)
SELECT '${escape(name)}', '${escape(email)}', '${hash}', r.id, 1
FROM roles r WHERE r.slug = 'administrator'
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role_id = VALUES(role_id), is_active = 1;
`,
  'utf8',
);

console.log(`✓ ${output}`);
console.log(`  admin: ${email}`);
