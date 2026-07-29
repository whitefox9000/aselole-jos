# Second instance on Supabase — itasset-supa.kdmworks.id

Runs the PostgreSQL build **alongside** the live site, which stays on cPanel
MySQL and is not touched. Same code, same uploads, different database — so the
Postgres version can be used in anger before anything is switched over.

> **Supabase itself needs no subdomain.** It is reached by connection string at
> `aws-0-ap-southeast-1.pooler.supabase.com`; nothing about it is served from
> your domain. This subdomain hosts *the app*, pointed at Supabase.

| | live today | this instance |
|---|---|---|
| URL | itasset.kdmworks.id | itasset-supa.kdmworks.id |
| App root | `/home/kdmworks/itasset_core` | `/home/kdmworks/itasset_supa` |
| Database | cPanel MySQL `kdmworks_itasset` | Supabase Postgres (Singapore) |
| Env vars | 9 | **5** |

Upload **`ict-deploy-full.zip`** — the rebuilt bundle carrying the `pg` driver.
It has already been booted with exactly the five variables below and served the
Supabase data, so the shape is known good.

---

## 1. DNS — Biznet Gio

`kdmworks.id` is on `satu.neodns.id` / `dua.neodns.id`, managed in the Biznet
Gio portal. Add an **A** record next to the existing `itasset` one:

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `itasset-supa` | `103.125.180.57` | 3600 |

Do this first: cPanel's AutoSSL cannot issue a certificate for a name that does
not resolve.

> If the site later shows `DNS_PROBE_FINISHED_NXDOMAIN` on your own PC even
> though the record is live, that is the 24-hour negative cache this zone sets —
> run `ipconfig /flushdns`, and clear Chrome's own cache at
> `chrome://net-internals/#dns`.

## 2. Create the domain

cPanel → **Domains** → **Create A New Domain**

| Field | Value |
|---|---|
| Domain | `itasset-supa.kdmworks.id` |
| Share document root | **unticked** |
| Document Root | `/public_html/itasset-supa.kdmworks.id` |

That folder stays empty — Passenger writes its own `.htaccess` there in step 4.

## 3. Upload the application

cPanel → **File Manager** → `/home/kdmworks` (the home folder, **not**
`public_html`)

1. **+ Folder** → `itasset_supa`
2. Open it → **Upload** → `ict-deploy-full.zip`
3. Select the zip → **Extract** → delete the zip afterwards

`index.js`, `client/`, `node_modules/`, `uploads/` and the rest must sit
directly in `itasset_supa`. If you end up with a nested folder, move the
contents up one level.

## 4. Create the Node.js application

cPanel → **Setup Node.js App** → **CREATE APPLICATION**

| Field | Value |
|---|---|
| Node.js version | same as the live app (24.x) |
| Application mode | **Production** |
| Application root | `itasset_supa` |
| Application URL | `itasset-supa.kdmworks.id` |
| Application startup file | `index.js` |

## 5. Environment variables — five, not nine

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | copy the whole line from `server/.env` on your PC |
| `JWT_SECRET` | the 96-character value from `DEPLOY-ENV.txt` |
| `JWT_EXPIRES_IN` | `12h` |
| `CORS_ORIGIN` | *(leave empty)* |

**No `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME`.** Those are
MySQL settings; the Postgres build reads `DATABASE_URL` only. Leaving them set
does no harm, but they are ignored.

**Copy `DATABASE_URL` verbatim — do not retype it.** Your database password
contains a `?`, which is a reserved URL character and is stored percent-encoded
as `%3F`. Typing the raw `?` produces `Invalid URL` and the app will not boot.
The correct line is already in `D:\K\laragon\www\ict\server\.env`.

Then press **CREATE**.

## 6. Check it

`https://itasset-supa.kdmworks.id/api/health` must answer:

```json
{"status":"ok","database":"connected"}
```

| What you see | Cause |
|---|---|
| `{"status":"ok",...}` | working |
| `Invalid URL` in the log | `DATABASE_URL` password not percent-encoded |
| `ENOTFOUND ...pooler.supabase.com` | DNS blip, or the host string was truncated on paste |
| `no pg_hba.conf entry` / TLS error | direct connection string used instead of the **session pooler** one |
| Passenger error page | app crashed on boot — check `JWT_SECRET` is set |

Then sign in with your normal account — the Supabase copy already holds your
user, all 9 departments, 10 categories, 77 spec fields and all 8 assets.

## 7. SSL

cPanel → **SSL/TLS Status** → tick `itasset-supa.kdmworks.id` → **Run AutoSSL**,
then turn on **Force HTTPS Redirect** for the domain.

---

## Things to know while both are running

**They are two separate databases.** Anything added on `itasset-supa` goes to
Supabase; anything added on `itasset` goes to cPanel MySQL. They do not sync.
Decide which one people should actually use, and say so — otherwise records get
entered into one and go missing from the other.

**This instance shares its database with local development.** `server/.env`
points at the same Supabase project, so testing locally writes to the same rows
this subdomain serves. Create a second free Supabase project as a dev database
if that becomes awkward.

**QR labels follow whichever domain you print from.** The pinned host was
removed, so a label printed on `itasset-supa.kdmworks.id` points there
permanently. Print production labels from the domain you intend to keep.

## When you switch over for real

1. Re-export the live MySQL database (phpMyAdmin → Export) — anything entered
   on `itasset.kdmworks.id` since the last export is not in Supabase yet.
2. Import that `.sql` into a local MySQL database, then:

   ```bash
   npm --prefix "D:/K/laragon/www/ict/server" install mysql2 --no-save
   ```

   ```bash
   node "D:/K/laragon/www/ict/server/scripts/mysql-to-postgres.mjs"
   ```

   Set `MYSQL_DATABASE` to whatever you named the local import. The script
   empties the target first, so it is safe to re-run.
3. On the **live** app, swap the five variables in for the nine, upload the same
   bundle and Restart.
4. Retire this subdomain, or repoint it, so two URLs do not serve the same
   database under different names.
