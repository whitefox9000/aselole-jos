/**
 * Builds a cPanel-ready bundle in ./deploy
 *
 *   node build-deploy.mjs
 *
 * The result is a single Node application: Express serves the API and the
 * compiled front end from the same origin, so only one app needs hosting.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const deploy = path.join(root, 'deploy');

const step = (message) => console.log(`\n▸ ${message}`);

step('Building the front end (production mode)');
execSync('npm run build', { cwd: path.join(root, 'app'), stdio: 'inherit' });

step('Clearing ./deploy');
fs.rmSync(deploy, { recursive: true, force: true });
fs.mkdirSync(deploy, { recursive: true });

step('Copying the server');
for (const entry of ['index.js', 'package.json', 'package-lock.json']) {
  const source = path.join(root, 'server', entry);
  if (fs.existsSync(source)) fs.copyFileSync(source, path.join(deploy, entry));
}
for (const dir of ['lib', 'routes', 'db', 'scripts']) {
  fs.cpSync(path.join(root, 'server', dir), path.join(deploy, dir), {
    recursive: true,
  });
}

step('Copying the built front end into ./deploy/client');
fs.cpSync(path.join(root, 'app', 'dist'), path.join(deploy, 'client'), {
  recursive: true,
});

step('Copying the uploads folder');
// Branch logos are referenced by path from the database, so they have to
// travel with the bundle or every logo 404s on the new host.
const uploadsSource = path.join(root, 'server', 'uploads');
const uploadsTarget = path.join(deploy, 'uploads');
fs.mkdirSync(uploadsTarget, { recursive: true });
if (fs.existsSync(uploadsSource)) {
  fs.cpSync(uploadsSource, uploadsTarget, { recursive: true });
}
fs.writeFileSync(path.join(uploadsTarget, '.gitkeep'), '');

step('Stamping the build');
// /api/health reports this, so "did my upload actually take effect?" is a
// question the URL answers rather than a guess.
fs.writeFileSync(
  path.join(deploy, 'build-info.json'),
  JSON.stringify({ builtAt: new Date().toISOString() }, null, 2),
);

step('Writing .env.example');
fs.writeFileSync(
  path.join(deploy, '.env.example'),
  `# Copy to .env, or set these as environment variables in cPanel's
# "Setup Node.js App" screen (preferred - nothing sensitive on disk).

NODE_ENV=production

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=cpaneluser_ict
DB_PASSWORD=
DB_NAME=cpaneluser_ict

# Generate a unique value, e.g.  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=
JWT_EXPIRES_IN=12h

# Leave CORS_ORIGIN empty: the API and the front end share one origin.
CORS_ORIGIN=

# Only used by "npm run setup" to create the first administrator. Not needed
# when the database is imported from a dump that already holds the users.
ADMIN_NAME=IT Administrator
ADMIN_EMAIL=
ADMIN_PASSWORD=

# PORT is assigned by Passenger - do not set it.
`,
);

const files = fs
  .readdirSync(deploy, { recursive: true })
  .filter((entry) => fs.statSync(path.join(deploy, entry)).isFile()).length;

console.log(`\n✓ deploy/ ready — ${files} files`);
console.log('  Upload its contents as the Node application root on cPanel.');
