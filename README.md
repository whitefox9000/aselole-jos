# IT Asset Management

IT asset inventory for ARTOTEL Wanasaba Dieng. React 19 + Vite + Tailwind 4
front end and an Express API, served from a single origin in production.

```
app/      front end (Vite, port 5173)
server/   Express REST API (port 5100)
```

**Database: PostgreSQL on Supabase** (Singapore, `ap-southeast-1`). The app
reads one variable, `DATABASE_URL`; the old `DB_HOST` / `DB_USER` / `DB_PASSWORD`
settings are from the MySQL version and are ignored.

## Running locally

Copy `server/.env.example` to `server/.env` and set `DATABASE_URL` to the
Supabase string from **Connect → Session pooler** — not *Direct connection*,
which is IPv6-only.

> Percent-encode reserved characters in the password: `?` becomes `%3F`,
> `#` becomes `%23`. An unencoded one gives `Invalid URL` and the app will not
> start.

Two terminals:

```bash
npm --prefix server run dev
```

```bash
npm --prefix app run dev
```

Then sign in at http://localhost:5173. `npm --prefix server run setup` applies
`server/db/schema.postgres.sql` and creates the owner account; add `-- --fresh`
to drop and rebuild every table.

## Modules

- **Overview** — totals by operational state, recent devices, per-unit breakdown.
- **Asset Inventory** — assets with category-driven spec sheets, operational
  state, holder and department, and printable QR labels. Scanning one opens
  `/a/<token>`, a public spec sheet branded with the unit's logo and colours.
- **Settings** — Unit / Branch, Asset Category & Specs, Departments, Users &
  Role Access.

## Asset codes

Each unit sets a template in **Settings → Unit / Branch**:

```
{branch}/{dept}/{category}/{seq}/{month_roman}/{year}  ->  KLM/FA/NB/01/VII/2026
```

Tokens: `{branch}` `{dept}` `{category}` `{seq}` `{seq:3}` `{month_roman}`
`{month}` `{year}` `{year2}`. An empty template falls back to `PC-0001`.

The running number lives in `asset_code_counters`, one per **branch +
department + category**, which is what keeps `KLM/FA/NB/01` and `KLM/FA/MT/01`
independent. Moving an asset between unit, department or category — or deleting
one — renumbers the affected branches automatically so each group stays
`01, 02, 03`. **Sync codes** on the Unit / Branch card covers the remaining
trigger, the template itself changing; it previews before writing.

Scanning is never affected: a QR label encodes `/a/<qr_token>`, which never
changes. Only the code *printed* on a sticker goes stale, so reprint after a
renumber. Generator: [server/lib/asset-code.js](server/lib/asset-code.js), with
[app/src/lib/asset-code.ts](app/src/lib/asset-code.ts) mirroring it for the
form preview — keep the two in step.

## QR labels

`assetScanUrl` builds the target from `VITE_PUBLIC_BASE_URL`
([app/.env.production](app/.env.production)), falling back to the current origin
when empty — which is how it runs today. Pin it only once a second domain is
actually serving the app; pinning to a name that does not resolve makes every
printed label dead.

## Deploying

[GO-LIVE-SUPABASE.md](GO-LIVE-SUPABASE.md). `node build-deploy.mjs` produces
`deploy/` — one Node application serving the API and the built front end from a
single origin, ready for cPanel's *Setup Node.js App*.

Moving data from a MySQL export:
[server/scripts/mysql-to-postgres.mjs](server/scripts/mysql-to-postgres.mjs).
When the database cannot be reached,
[server/scripts/porttest.mjs](server/scripts/porttest.mjs) checks whether
outbound 5432 is allowed at all.

## Notes

- The data layer keeps mysql2's call shape and translates to `pg` underneath
  ([server/lib/db.js](server/lib/db.js)) — `?` placeholders, `insertId`,
  `[rows]` destructuring. Statements needing an id carry `RETURNING id`.
- Booleans are `SMALLINT`, not `BOOLEAN`: the API compares `is_active = 1` and
  the front end types it as `number`.
- Postgres `LIKE` is case-sensitive, so searches use `ILIKE`.
- Spec sheets can be copied between categories; fields already present are
  skipped.
- Role permissions are a JSON array; `["*"]` means full access.
- Uploaded logos go to `server/uploads`, served from `/uploads`. They are not in
  git — back them up with the database.
