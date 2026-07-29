/**
 * Is outbound PostgreSQL allowed off this server?
 *
 * Deliberately self-contained: no imports from the app, no environment
 * variables, no password. cPanel's "Run JS script" does not necessarily pass
 * the application's environment through, so this asks nothing of it.
 *
 * Run with:  scripts/porttest.mjs
 */
import net from 'node:net';

/**
 * Hard stop. cPanel serialises operations on an application, so a script that
 * hangs also blocks Stop and Restart - the whole app becomes unmanageable until
 * the process dies. A socket timeout does not cover a stalled DNS lookup, so
 * this guarantees an exit no matter where it gets stuck.
 */
const watchdog = setTimeout(() => {
  console.error('\nwatchdog: giving up after 30s and exiting.');
  process.exit(1);
}, 30000);

const targets = [
  ['supabase pooler', 'aws-0-ap-southeast-1.pooler.supabase.com', 5432],
  ['supabase pooler', 'aws-0-ap-southeast-1.pooler.supabase.com', 6543],
  ['control: https', 'supabase.com', 443],
  ['control: https', 'github.com', 443],
];

const tryConnect = (host, port) =>
  new Promise((resolve) => {
    const started = Date.now();
    const socket = net.connect({ host, port, timeout: 6000 });
    const done = (result) => {
      socket.destroy();
      resolve(`${result}  (${Date.now() - started}ms)`);
    };
    socket.on('connect', () => done('OPEN'));
    socket.on('timeout', () => done('BLOCKED - timed out, packets dropped'));
    socket.on('error', (error) => done(`BLOCKED - ${error.code}`));
  });

for (const [label, host, port] of targets) {
  const result = await tryConnect(host, port);
  console.log(`${label.padEnd(16)} ${host}:${String(port).padEnd(5)} ${result}`);
}

console.log(
  '\nIf 443 is OPEN but 5432 and 6543 are BLOCKED, this host firewalls outbound\n' +
    'PostgreSQL. Only the hosting provider can change that.',
);

clearTimeout(watchdog);
