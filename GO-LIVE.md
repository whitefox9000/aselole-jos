# Go-live checklist — itasset.kdmworks.id

Written against the account in the screenshots: cPanel user **`kdmworks`**,
home **`/home/kdmworks`**, cPanel 134 (Jupiter), Node **22.22.2** available.

Do the steps in order. Step 3 must come before step 5 — the Node.js app can only
attach to a domain that already exists.

---

## What you upload

Only one file goes to the server:

| File | Goes where |
|---|---|
| `ict-deploy-full.zip` | extracted into `/home/kdmworks/itasset_app` |
| `ict-production-data.sql` | imported through phpMyAdmin, not uploaded as a file |
| `DEPLOY-ENV.txt` | **stays on your PC** — you copy values out of it |
| `ict-deploy.zip` | not needed (same bundle without `node_modules`) |

`ict-deploy-full.zip` already contains `node_modules`, so you never need a
terminal or the *Run NPM Install* button. Every dependency is pure JavaScript,
so a bundle built on Windows runs unchanged on Linux.

---

## 1. Create the database

cPanel → **MySQL® Databases**

1. **Create New Database** → `itasset` → it becomes **`kdmworks_itasset`**
2. **Add New User** → `itasset` → **`kdmworks_itasset`** → set a strong password
   and save it somewhere; you need it in step 6
3. **Add User To Database** → pick both → **ALL PRIVILEGES** → Make Changes

Write down the three values — they go straight into the environment variables:

```
DB_NAME = kdmworks_itasset
DB_USER = kdmworks_itasset
DB_PASSWORD = <what you just set>
```

> The `kdmworks_` prefix is added by cPanel automatically. Use the full prefixed
> names, not what you typed in the box.

## 2. Import your data

cPanel → **phpMyAdmin** → select **`kdmworks_itasset`** in the left list →
**Import** tab → **Choose File** → `ict-production-data.sql` → **Import**.

You should see 9 tables appear: `asset_categories`, `asset_code_counters`,
`asset_spec_fields`, `asset_specs`, `assets`, `branches`, `departments`,
`roles`, `users`.

This carries everything from your local machine — the ARTOTEL Wanasaba branch,
9 departments, 10 asset categories with all 77 spec fields, your asset, and
**your own login**. You sign in on the live site with the same email and
password you use locally. No setup script runs on the server.

## 3. Create the domain

cPanel → **Domains** → **Create A New Domain**

| Field | Value |
|---|---|
| Type | Registered Domain |
| Domain | `itasset.kdmworks.id` |
| Share document root | **leave unticked** |
| Document Root | `/public_html/itasset.kdmworks.id` (the default) |

Submit. That folder stays essentially empty — cPanel writes a Passenger
`.htaccess` into it in step 5. **Do not put the application files there.**

## 4. Upload the application

cPanel → **File Manager**

1. Navigate to `/home/kdmworks` (the home folder, **not** `public_html`)
2. **+ Folder** → `itasset_app`
3. Open `itasset_app` → **Upload** → `ict-deploy-full.zip` (24 MB, give it a
   minute)
4. Back in File Manager, select the zip → **Extract** → extract into
   `/home/kdmworks/itasset_app`
5. Delete the zip afterwards

When it is done, `/home/kdmworks/itasset_app` should contain **`index.js`,
`package.json`, `client/`, `db/`, `lib/`, `node_modules/`, `routes/`,
`scripts/`, `uploads/`** at the top level. If instead you see a nested
`ict-deploy-full/` folder, move the contents up one level — `index.js` must sit
directly in `itasset_app`.

> The application lives **outside** `public_html` on purpose. Anything inside the
> web root can be fetched directly — `db/schema.sql` and your uploads would be
> downloadable by anyone who guesses the path.

## 5. Create the Node.js application

cPanel → **Setup Node.js App** → **CREATE APPLICATION**

| Field | Value |
|---|---|
| Node.js version | `22.22.2` |
| Application mode | **Production** ← change this, it defaults to Development |
| Application root | `itasset_app` |
| Application URL | pick `itasset.kdmworks.id` from the dropdown, leave the path box empty |
| Application startup file | `index.js` |

Do not press CREATE yet if the Environment variables panel is already visible —
fill it in first (step 6). If your build only shows that panel after the app
exists, press **CREATE**, then reopen the app from **WEB APPLICATIONS** and add
them there.

**Application mode must be Production.** It sets `NODE_ENV=production`, which is
what turns on the security headers, the compression and the strict CORS
behaviour.

## 6. Environment variables

Still on the Node.js app screen → **⊕ ADD VARIABLE** for each row. Nine in
total. Copy `JWT_SECRET` from `DEPLOY-ENV.txt` on your PC.

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `3306` |
| `DB_USER` | `kdmworks_itasset` |
| `DB_PASSWORD` | the password from step 1 |
| `DB_NAME` | `kdmworks_itasset` |
| `JWT_SECRET` | the 96-character value in `DEPLOY-ENV.txt` |
| `JWT_EXPIRES_IN` | `12h` |
| `CORS_ORIGIN` | *(leave the value empty)* |

Then press **CREATE** / **RESTART**.

Notes on the ones people get wrong:

- **Do not set `PORT`.** Passenger assigns it. Setting it breaks startup.
- **Leave `CORS_ORIGIN` empty.** The API and the front end are the same origin,
  so no cross-origin access is needed — or allowed.
- **`ADMIN_EMAIL` / `ADMIN_PASSWORD` are not needed.** They are only read by the
  setup script, and your accounts arrived with the import in step 2.
- The server **deliberately refuses to boot** if `JWT_SECRET` is missing or is
  still the development default. If the app will not start, check this first.

## 7. Check it

Open `https://itasset.kdmworks.id/api/health`. It must answer:

```json
{"status":"ok","database":"connected"}
```

| What you see | What it means |
|---|---|
| `{"status":"ok","database":"connected"}` | everything is wired up |
| `{"status":"error","database":"Access denied..."}` | `DB_USER` / `DB_PASSWORD` / `DB_NAME` wrong, or the user was not added to the database in step 1 |
| `{"status":"error","database":"Unknown database..."}` | `DB_NAME` is missing the `kdmworks_` prefix |
| 503 / "We're sorry" Passenger page | app crashed on boot — open the app's stderr log; usually `JWT_SECRET` |
| cPanel default page | `Application URL` is not bound to this domain, or the domain's document root is wrong |

Then open `https://itasset.kdmworks.id` and sign in with your normal account.

## 8. SSL

cPanel → **SSL/TLS Status** → tick `itasset.kdmworks.id` → **Run AutoSSL**.
Then confirm `https://itasset.kdmworks.id/api/health` still answers.

Turn on **Force HTTPS Redirect** for the domain (Domains → the domain → toggle).
QR labels use `https://`, so the site must answer on HTTPS.

---

## 9. Adding itasset.artotelwanasaba.com

This is the name your QR labels point at, so it has to reach the same
application — not a copy.

**First**, at whoever hosts DNS for `artotelwanasaba.com`, add a record for
`itasset` pointing at this server:

```
itasset.artotelwanasaba.com.   CNAME   itasset.kdmworks.id.
```

(If the DNS provider will not accept a CNAME there, use an `A` record with the
server's IP — cPanel shows it under *Server Information*.)

**Then**, cPanel → **Domains** → **Create A New Domain**:

| Field | Value |
|---|---|
| Domain | `itasset.artotelwanasaba.com` |
| Document Root | `/public_html/itasset.kdmworks.id` ← **the same folder as the first domain** |

Pointing the second domain at the *same* document root is what makes it serve
the same app: Passenger is triggered by the `.htaccess` sitting in that folder,
so any domain whose root is that folder runs the same Node application, against
the same database. Nothing in the app config changes and `CORS_ORIGIN` stays
empty.

Finally run **AutoSSL** again so the certificate covers the new name, and check
`https://itasset.artotelwanasaba.com/api/health`.

> If cPanel refuses to reuse the document root, the alternative is to add
> `artotelwanasaba.com` as an **Alias** on the account and create the subdomain
> under it with the same root. Either way the goal is one document root, one
> Node app, one database.

---

## 10. Print the QR labels

Only after step 9 is live.

Labels are pinned to `https://itasset.artotelwanasaba.com` at build time, so it
does not matter which of the two domains you are signed in to when you print —
but **do not print from localhost**, where the pinning falls back to your own PC.

Asset Inventory → tick the assets → **Print QR labels** → A4, 30 × 42 mm each,
5 per row, 30 per sheet.

Scan one with a phone before printing a whole batch.

---

## Redeploying later

On your PC:

```bash
node "D:/K/laragon/www/ict/build-deploy.mjs"
```

Then re-zip `deploy/` (see the warning in [DEPLOY.md](DEPLOY.md) about
`Compress-Archive` writing backslash paths), upload, extract over the top, and
press **RESTART** in the Node.js app screen.

**Never overwrite `uploads/` on the server** — it holds logos uploaded since the
last deploy. And re-import the database only if you intend to wipe live data;
the import in step 2 is a one-time operation.
