/**
 * Works out why the server cannot reach PostgreSQL.
 *
 * On cPanel: Setup Node.js App -> the application -> "Run JS script" ->
 * enter  scripts/diagnose-db.mjs
 *
 * Nothing is written; it only reports. The password is never printed.
 */
import 'dotenv/config';
import net from 'node:net';
import { Pool } from 'pg';

/**
 * Hard stop - see porttest.mjs. A hung script holds cPanel's per-application
 * lock and blocks Stop and Restart along with it.
 */
const watchdog = setTimeout(() => {
  console.error('\nwatchdog: giving up after 45s and exiting.');
  process.exit(1);
}, 45000);

const line = (label, value) => console.log(`${label.padEnd(26)} ${value}`);

console.log('--- environment ---');
const url = process.env.DATABASE_URL?.trim();
line('NODE_ENV', process.env.NODE_ENV || '(unset)');
line('DATABASE_URL set', url ? 'yes' : 'NO  <-- this alone breaks it');
line('legacy DB_HOST set', process.env.DB_HOST ? 'yes (ignored)' : 'no');

if (!url) {
  console.log(
    '\nDATABASE_URL is missing. The PostgreSQL build reads only that variable;\n' +
      'DB_HOST / DB_USER / DB_PASSWORD are leftovers from the MySQL version and\n' +
      'are ignored. Add DATABASE_URL in Setup Node.js App and restart.',
  );
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(url);
  line('URL parses', 'yes');
} catch (error) {
  console.log(`\nDATABASE_URL will not parse: ${error.message}`);
  console.log(
    'Most often the password contains a reserved character such as ? # @ or /\n' +
      'and must be percent-encoded (? becomes %3F). Copy the line from\n' +
      'server/.env verbatim rather than retyping it.',
  );
  process.exit(1);
}

const host = parsed.hostname;
const port = Number(parsed.port || 5432);
line('host', host);
line('port', port);
line('user', decodeURIComponent(parsed.username));
line('database', parsed.pathname.replace(/^\//, ''));
line('password length', decodeURIComponent(parsed.password).length);

// --- 1. DNS -----------------------------------------------------------------
console.log('\n--- 1. DNS ---');
let addresses = [];
try {
  const dns = await import('node:dns/promises');
  addresses = await dns.lookup(host, { all: true });
  line('resolves to', addresses.map((a) => `${a.address} (IPv${a.family})`).join(', '));
} catch (error) {
  line('FAILED', `${error.code} ${error.message}`);
  console.log('\nThe host name does not resolve from this server.');
  process.exit(1);
}

// --- 2. can we open a TCP socket on 5432? -----------------------------------
console.log('\n--- 2. TCP connect ---');
const tcp = await new Promise((resolve) => {
  const socket = net.connect({ host, port, timeout: 12000 });
  socket.on('connect', () => { socket.destroy(); resolve({ ok: true }); });
  socket.on('timeout', () => { socket.destroy(); resolve({ ok: false, why: 'timed out' }); });
  socket.on('error', (error) => resolve({ ok: false, why: `${error.code} ${error.message}` }));
});
line(`${host}:${port}`, tcp.ok ? 'reachable' : `BLOCKED - ${tcp.why}`);

// --- 3. is outbound working at all? ----------------------------------------
console.log('\n--- 3. control test: outbound on 443 ---');
// A plain TCP connect, not TLS: we are testing whether the firewall lets
// traffic out, and a certificate mismatch would otherwise read as "blocked".
const https = await new Promise((resolve) => {
  const socket = net.connect({ host: 'supabase.com', port: 443, timeout: 12000 });
  socket.on('connect', () => { socket.destroy(); resolve({ ok: true }); });
  socket.on('timeout', () => { socket.destroy(); resolve({ ok: false, why: 'timed out' }); });
  socket.on('error', (error) => resolve({ ok: false, why: `${error.code} ${error.message}` }));
});
line('supabase.com:443', https.ok ? 'reachable' : `blocked - ${https.why}`);

// --- 4. a real Postgres login ----------------------------------------------
console.log('\n--- 4. PostgreSQL handshake ---');
const pool = new Pool({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
  max: 1,
});
try {
  const result = await pool.query('SELECT current_database() AS db, version() AS v');
  line('connected as', result.rows[0].db);
  line('server', result.rows[0].v.split(',')[0]);
  console.log('\nDatabase is reachable. If the app still fails, restart it so it');
  console.log('picks up the current environment variables.');
} catch (error) {
  line('FAILED', error.message || error.code || error.name || '(empty message)');
  if (error.code) line('code', error.code);
  if (Array.isArray(error.errors)) {
    for (const sub of error.errors) {
      line('  cause', `${sub.code || sub.name}: ${sub.message}`);
    }
  }
  console.log('\nReading the result:');
  if (!tcp.ok && https.ok) {
    console.log(
      `  Outbound HTTPS works but ${port} does not. This host firewalls outbound\n` +
        `  PostgreSQL. Ask Neo Hosting to allow outbound TCP ${port} to\n` +
        `  ${addresses.map((a) => a.address).join(', ')} - that is the only fix;\n` +
        '  Supabase has no Postgres endpoint on 443.',
    );
  } else if (!https.ok) {
    console.log('  All outbound traffic looks blocked. That is a host firewall question.');
  } else if (error.code === '28P01') {
    console.log('  The password is wrong. Reset it in Supabase and update DATABASE_URL.');
  } else if (error.code === 'ENOTFOUND') {
    console.log('  The host name is wrong or was truncated when pasted.');
  } else {
    console.log('  TCP is open but the handshake failed - check the user and password,');
    console.log('  and that the session pooler string was used, not the direct one.');
  }
} finally {
  await pool.end().catch(() => {});
  clearTimeout(watchdog);
}
