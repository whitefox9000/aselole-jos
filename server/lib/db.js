import 'dotenv/config';
import pg from 'pg';

/**
 * PostgreSQL (Supabase) access layer.
 *
 * The application was written against mysql2 and every query in it goes
 * through the four helpers below, so rather than rewriting ~112 statements
 * this module keeps the mysql2 shape and translates underneath:
 *
 *   - `?` placeholders are rewritten to $1, $2, ... (string literals skipped)
 *   - `execute()` returns { insertId, affectedRows } like a ResultSetHeader
 *   - a transaction hands back a connection whose `execute()` resolves to
 *     [rows] for SELECT and [header] for everything else, matching mysql2
 *
 * Statements that need `insertId` carry an explicit `RETURNING id`; the shim
 * does not add one, because tables without an `id` column (asset_code_counters)
 * and `ON CONFLICT DO NOTHING` would both break if it did.
 */

const { Pool, types } = pg;

// mysql2 was configured with dateStrings: ['DATE'], so DATE columns arrived as
// 'YYYY-MM-DD' strings. node-postgres parses them into Date objects by default,
// which would shift purchase/warranty dates by the server's offset and render
// wrong. Hand them back untouched instead.
types.setTypeParser(1082, (value) => value);

// COUNT() is int8, which node-postgres returns as a string to stay safe with
// values over 2^53. mysql2 returned a number and the app compares them
// numerically, so convert. Counts here are row tallies, nowhere near the limit.
types.setTypeParser(20, (value) => (value === null ? null : Number(value)));

const connectionString = process.env.DATABASE_URL?.trim();

// Falling back to localhost in production is never right: it fails as an
// AggregateError with an empty message, which tells nobody anything. Say so.
if (!connectionString && process.env.NODE_ENV === 'production') {
  console.error(
    'DATABASE_URL is not set. The PostgreSQL build needs it; the old DB_HOST / ' +
      'DB_USER / DB_PASSWORD variables are ignored.',
  );
  process.exit(1);
}

export const pool = new Pool(
  connectionString
    ? {
        connectionString,
        // Supabase terminates TLS with its own chain; verifying it needs the
        // CA bundle shipped out of band, which the platform does not require.
        ssl: { rejectUnauthorized: false },
        max: 10,
      }
    : {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 5432),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'postgres',
        max: 10,
      },
);

/**
 * Rewrites mysql2's `?` placeholders as Postgres `$n`, leaving any `?` that
 * sits inside a quoted string alone.
 */
export function toPositional(sql) {
  let out = '';
  let index = 0;
  let quote = null;

  for (let i = 0; i < sql.length; i += 1) {
    const character = sql[i];

    if (quote) {
      out += character;
      // '' and "" are escaped quotes inside a literal, not the end of one.
      if (character === quote) {
        if (sql[i + 1] === quote) {
          out += sql[i + 1];
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      out += character;
      continue;
    }

    if (character === '?') {
      index += 1;
      out += `$${index}`;
      continue;
    }

    out += character;
  }

  return out;
}

/** mysql2 returned a ResultSetHeader for writes; mimic the fields used. */
const toHeader = (result) => ({
  insertId: result.rows?.[0]?.id ?? 0,
  affectedRows: result.rowCount ?? 0,
  rows: result.rows ?? [],
});

const isSelect = (result) => result.command === 'SELECT';

async function run(client, sql, params) {
  return client.query(toPositional(sql), params);
}

/** Run a query and return the rows. */
export async function query(sql, params = []) {
  const result = await run(pool, sql, params);
  return result.rows;
}

/** Run a query and return the first row (or null). */
export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length ? rows[0] : null;
}

/** Run an INSERT/UPDATE/DELETE and return a mysql2-shaped result. */
export async function execute(sql, params = []) {
  const result = await run(pool, sql, params);
  return toHeader(result);
}

/**
 * Run the callback inside a transaction. The connection it receives exposes
 * `execute()` with mysql2's `[rowsOrHeader]` return shape, so route code that
 * destructures `const [[row]] = await conn.execute(...)` keeps working.
 */
export async function transaction(handler) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const conn = {
      execute: async (sql, params = []) => {
        const result = await run(client, sql, params);
        return [isSelect(result) ? result.rows : toHeader(result)];
      },
      query: async (sql, params = []) => {
        const result = await run(client, sql, params);
        return [isSelect(result) ? result.rows : toHeader(result)];
      },
    };
    const result = await handler(conn);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
