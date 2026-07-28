# Deploying to cPanel — itasset.kdmworks.id

The production bundle is **one Node application**: Express serves the REST API
*and* the compiled front end from the same origin. No second subdomain, no CORS,
no reverse-proxy path juggling.

`itasset.kdmworks.id` is the host and holds the data. `itasset.artotelwanasaba.com`
is pointed at it afterwards — see [Repointing the second domain](#8-repointing-the-second-domain).

## 0. Check this first

cPanel → **Software → Setup Node.js App** must exist, with Node **18 or newer**.
Without it the API cannot run and none of the steps below apply — ask your host
to enable it, or host the API elsewhere.

## 1. What to upload

Everything is already built at the repository root:

| File | What it is |
|---|---|
| `ict-deploy-full.zip` | the application **including `node_modules`** — use this one |
| `ict-deploy.zip` | same bundle without `node_modules`, for when npm is available |
| `ict-production-data.sql` | your current database: schema **and** data |
| `DEPLOY-ENV.txt` | the environment variables, with a generated `JWT_SECRET` |

Do **not** upload `DEPLOY-ENV.txt` to the server — it is a note for you to copy
values from.

To rebuild after a code change, see [Redeploying](#redeploying-after-a-change).

## 2. Database

1. cPanel → **MySQL Databases** → create a database and a user, grant **ALL**.
   Note the prefixed names, e.g. `kdmw1234_itasset` / `kdmw1234_itassetuser`.
2. cPanel → **phpMyAdmin** → select that database → **Import** →
   `ict-production-data.sql` → **Go**.

That file is a full dump of the local database: the schema plus every branch,
department, asset category, spec field, asset and user — including your own
account, so you sign in with the **same email and password as local**. No setup
script needs to run on the server.

The dump uses `utf8mb4_unicode_ci` and contains no MySQL-8-only syntax, so it
imports into MariaDB hosts too.

## 3. Subdomain

Create `itasset.kdmworks.id` with **Force HTTPS** on. cPanel will make a
document root for it inside `public_html`; leave that folder alone — Passenger
writes its own `.htaccess` there.

## 4. Upload the bundle

Put the application **outside** `public_html`. A subdomain folder inside the main
document root can otherwise be fetched directly, e.g.
`https://kdmworks.id/itasset.kdmworks.id/db/schema.sql`.

In File Manager, at the home folder:

1. **+ Folder** → `itasset_app`
2. Open it → **Upload** → `ict-deploy-full.zip`
3. Select the zip → **Extract** → delete the zip afterwards

Use **`ict-deploy-full.zip`** — it already contains `node_modules`, so no
terminal and no *Run NPM Install* is needed. Every dependency is pure
JavaScript (no compiled binaries), so a folder built on Windows runs unchanged
on the server.

If the application-root selector refuses a path outside `public_html`, use
`public_html/itasset.kdmworks.id` instead and add a `.htaccess` there containing
`Require all denied` so the source stays unreachable.

## 5. Create the Node application

cPanel → **Setup Node.js App** → *Create Application*:

| Field | Value |
|---|---|
| Node.js version | 18 or newer (22.x preferred) |
| Application mode | `Production` |
| Application root | `itasset_app` |
| Application URL | pick `itasset.kdmworks.id`, leave the path box empty |
| Application startup file | `index.js` |

### Environment variables

They go in the **Environment variables** panel at the bottom of the same
screen. Click **⊕ ADD VARIABLE**, type the name and value, confirm, repeat.
If the panel only appears after the app exists, press **CREATE** first, then
reopen the application and add them.

Copy the values from `DEPLOY-ENV.txt`:

```
NODE_ENV=production
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=<your prefixed db user>
DB_PASSWORD=<the database password>
DB_NAME=<your prefixed db name>
JWT_SECRET=<the 96-character value in DEPLOY-ENV.txt>
JWT_EXPIRES_IN=12h
CORS_ORIGIN=
```

Nine lines and no more. `ADMIN_*` is only read by `setup-database.js`, which you
are not running — the accounts arrive with the import.

Leave `PORT` unset — Passenger assigns it. Leave `CORS_ORIGIN` empty — the app
and API share one origin, so no cross-origin access is needed or allowed.

**The server refuses to start in production if `JWT_SECRET` is missing or still
the development default.** That is deliberate; if the app will not boot, check
this variable first.

## 6. Start it

Press **CREATE** (or **Restart**), then open
`https://itasset.kdmworks.id/api/health`. It should answer:

```
{"status":"ok","database":"connected"}
```

Then sign in at `https://itasset.kdmworks.id` with your existing account.

## 7. SSL

cPanel → **SSL/TLS Status** → run AutoSSL for the subdomain, then confirm
`/api/health` still answers over `https://`.

## 8. Repointing the second domain

`itasset.artotelwanasaba.com` should serve the same application rather than a
copy — one database, one set of asset codes.

The simplest arrangement is a DNS `CNAME` from `itasset.artotelwanasaba.com` to
`itasset.kdmworks.id`, then add `itasset.artotelwanasaba.com` as an **Alias**
(*Aliases* / *Addon Domains*) on the account so cPanel answers for it and
AutoSSL issues a certificate covering it.

Because both names hit the same Node app on the same origin, nothing in the
application needs to change and `CORS_ORIGIN` stays empty.

## QR labels always point at itasset.artotelwanasaba.com

A printed sticker is permanent: whatever host it embeds is where every future
scan goes, for the life of the machine. Since the app answers on two domains,
the label host is **pinned at build time** rather than taken from whichever
domain the person printing happened to be signed in to.

It is set in [app/.env.production](app/.env.production):

```
VITE_PUBLIC_BASE_URL=https://itasset.artotelwanasaba.com
```

So a label printed while signed in to `itasset.kdmworks.id` still reads
`https://itasset.artotelwanasaba.com/a/<token>`. Leave the value empty and the
app falls back to the current origin, which is what local development wants —
`app/.env` deliberately does not set it, so labels printed from localhost stay
on localhost.

**This makes `itasset.artotelwanasaba.com` the name your hardware depends on.**
Keep that DNS record pointing at the host for as long as the labels are in
service. If the public name ever changes, update the variable, re-run
`build-deploy.mjs`, redeploy — and note that stickers already on hardware keep
the old address until reprinted.

## After go-live

- **Labels can be printed from either domain** — the host is pinned, so you no
  longer have to remember which site you are on. Asset Inventory → tick the
  assets → **Print QR labels** lays them out on A4 at 30 × 42 mm each
  (5 per row, 30 per sheet). Do not print from localhost: there the fallback
  applies and the codes point at your own PC.
- **Back up** `uploads/` (branch logos) along with the database. The bundle ships
  with the logos you have uploaded so far; anything added later lives only on the
  server.

## Redeploying after a change

```bash
node "D:/K/laragon/www/ict/build-deploy.mjs"
```

That rebuilds `deploy/`. Re-zip it (see `scripts` note below), upload the changed
files, and hit **Restart** in the Node.js App screen. **Do not overwrite
`uploads/`** on the server — it holds logos uploaded since the last deploy.

> Zip the *contents* of `deploy/`, so `index.js` sits at the archive root.
> Avoid PowerShell's `Compress-Archive`: on Windows PowerShell 5.1 it writes
> backslash path separators, which Linux `unzip` turns into files literally
> named `client\index.html` instead of a `client/` directory. The app then boots
> but serves nothing.

## What is hardened for production

- `helmet` security headers and gzip compression.
- Sign-in throttled to 10 attempts per 15 minutes per IP.
- `trust proxy` enabled so throttling sees real client IPs behind Passenger.
- Cross-origin requests refused in production unless `CORS_ORIGIN` names them.
- Boot refused if `JWT_SECRET` is absent or unchanged from the dev default.
