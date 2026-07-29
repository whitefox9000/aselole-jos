# IT Asset Management

> **Active development is on the [`postgres-migration`](../../tree/postgres-migration)
> branch**, which moves the database to PostgreSQL on Supabase and carries the
> current README and deployment guide. This branch is the MySQL version that
> serves `itasset.kdmworks.id` today; it is kept as the record of what is live.

IT asset inventory and tracking. Metronic (React 19 + Vite + Tailwind 4) front
end, Express + MySQL API. Nothing is hard-coded or seeded except the owner
account — every list is empty until you fill it in.

```
ict/
  app/        Metronic-based front end (Vite, port 5173)
  server/     Express + mysql2 REST API (port 5100)
```

## Running it

Two terminals, from the project root:

```bash
npm --prefix "D:/K/laragon/www/ict/server" run dev
```

```bash
npm --prefix "D:/K/laragon/www/ict/app" run dev
```

MySQL must be running — start it from Laragon. First-time database setup:

```bash
npm --prefix "D:/K/laragon/www/ict/server" run setup
```

Add `-- --fresh` to drop and rebuild every table.

Sign in at http://localhost:5173 with the account in `server/.env`
(`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

Laragon's Apache and PHP play no part in this app. If Laragon has auto-created
an `ict.test` virtual host, delete
`laragon/etc/apache2/sites-enabled/auto.ict.test.conf` — it would otherwise
serve the project folder, including `server/.env`, over HTTP.

## Modules

- **Overview** — asset totals by operational state, recently added devices and a
  per-unit breakdown.
- **Asset Inventory** — per-unit assets with category-driven hardware spec
  fields, operational state (Available / On Use / Maintenance / Retired), holder
  and department when in use, and a printable QR label. Scanning it opens
  `/a/<token>`, a public spec sheet branded with the unit's logo and colours.
- **Settings** — Unit/Branch, Asset Category & Specs, Departments, Users & Role
  Access.

## Going live

`node build-deploy.mjs` produces `deploy/`, a single Node application that
serves both the API and the built front end from one origin — ready for cPanel's
"Setup Node.js App". The step-by-step guide lives on the `postgres-migration`
branch as `GO-LIVE-SUPABASE.md`.

## Asset codes

Each unit sets its own code template in **Settings → Unit / Branch**, e.g.

```
{branch}/{dept}/{category}/{seq}/{month_roman}/{year}   ->   KLM/ACC/NB/01/VII/2026
```

Tokens: `{branch}` `{dept}` `{category}` `{seq}` `{seq:3}` `{month_roman}`
`{month}` `{year}` `{year2}`. The running number is stored in
`asset_code_counters`, one per **branch + department + category**, and **never
resets** — a deleted asset does not free its number. Scoping it to the category
is what keeps `KLM/ACC/NB/01` and `KLM/ACC/MT/01` counting independently rather
than interleaving into `NB/01, MT/02, NB/03`. Leave the template empty and the
unit falls back to the category-prefix scheme (`PC-0001`).

Codes track the data they are built from. Whenever an asset moves unit,
department or category — or is deleted — the affected branches are renumbered
automatically, so each department + category group always reads `01, 02, 03`
with no gaps. Ordering within a group is by creation date, and the month and
year come from each asset's own creation date rather than today's.

**Sync codes** on the Unit / Branch card covers the one trigger the asset editor
cannot see: the format itself changing. It previews the before/after list before
writing anything, and refuses formats that would give two assets the same code.

Both paths share [server/lib/asset-code-sync.js](server/lib/asset-code-sync.js).
Scanning is never affected — a QR label encodes `/a/<qr_token>`, not the code —
but the code *printed* on existing stickers goes stale, so reprint them after a
renumber.

Because the code carries a department, every asset needs an **owning
department** — separate from the "who is holding it now" field, and fixed once
the asset exists.

The generator lives in [server/lib/asset-code.js](server/lib/asset-code.js);
[app/src/lib/asset-code.ts](app/src/lib/asset-code.ts) mirrors it for the form's
live preview. Keep the two in step.

## QR labels

`assetScanUrl` builds the scan target from `VITE_PUBLIC_BASE_URL`
([app/.env.production](app/.env.production)), falling back to the current origin
when it is empty. The app is reachable on two domains in production, so the
label host is pinned there rather than inferred — a printed sticker is permanent
and must not depend on which domain the operator was signed in to. Dev leaves it
unset so local labels point at localhost.

## Notes

- Spec sheets can be duplicated: pick **Copy spec fields from** when adding a
  category, or use **Copy fields from…** on an existing category card. Fields
  whose key is already present are skipped, so copying twice is harmless.
- Spec fields are defined per asset category and support text, number, choice
  list, date and long text — so a Desktop PC can collect Processor, RAM,
  Storage Type, PSU, Monitor and so on while a printer collects something else.
- Role permissions are stored as a JSON array; `["*"]` means full access.
- Uploaded logos are written to `server/uploads` and served from `/uploads`.
- The AWSB mark lives at `app/public/awsb-mark.svg` and is used for the sidebar
  logo, the loading screen and the favicon.
