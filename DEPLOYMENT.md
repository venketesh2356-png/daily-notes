# Production Deployment Guide (Cloudflare)

## Stack
- **Web frontend**: Cloudflare Pages (`frontend/`), live at `https://daily-notes-os.pages.dev`
- **API**: Cloudflare Workers (`worker/`), live at `https://daily-notes-api.venketesh2356.workers.dev`
- **Database**: Cloudflare D1 (`daily-notes-db`)
- **File storage**: Cloudflare R2 (`daily-notes-storage`)

Bindings, the crons (hourly clean-up, and reminders every minute) and non-secret variables live in `worker/wrangler.jsonc`.

---

## 1. Local development

1. Create `worker/.dev.vars` (ignored by git) with a local-only secret:
   ```env
   JWT_SECRET=<any-long-random-string>
   ```
2. Create the local database tables (first time only):
   ```bash
   npm run db:local
   ```
3. Start the API (port 8787) and the frontend (port 5173):
   ```bash
   npm run dev
   ```

Local development uses a local copy of D1 and R2, not production data.

Run the API tests (login, notes and share links) with `npm test`. They start their own temporary server and database.

---

## 2. Deploy the API

Run from `worker/`:

```bash
npx wrangler deploy
```

`JWT_SECRET` must be set as a Worker secret. Only run this for first-time setup or to rotate it; rotating signs everyone out:

```bash
npx wrangler secret put JWT_SECRET
```

For a database created before 2026-12-23, run this once before deploying:

```bash
npx wrangler d1 execute daily-notes-db --remote --file=migrations/2026-12-23-token-version.sql
npx wrangler d1 execute daily-notes-db --remote --file=migrations/2026-12-23-google-sign-in.sql
npx wrangler d1 execute daily-notes-db --remote --file=migrations/2026-12-23-push-reminders.sql
```

Reminder notifications need a `VAPID_KEYS` secret. Set it once and keep it: changing it stops notifications on every device until people turn them on again. This makes a key and stores it without showing it:

```bash
node -e 'const k=require("crypto").createECDH("prime256v1");process.stdout.write(k.generateKeys("base64url")+"."+k.getPrivateKey("base64url"))' | npx wrangler secret put VAPID_KEYS
```

New accounts are created with **Continue with Google**, which proves who owns the email. Existing password logins keep working. Each web address must be listed under **Authorized JavaScript origins** for `GOOGLE_CLIENT_ID` in Google Cloud Console, including `http://localhost:5173` for local development, and the OAuth consent screen must be published for people outside its test list to sign in.

Password sign-up is off. Setting `PASSWORD_SIGNUP_ENABLED` to `"true"` turns it back on, but those email addresses are not verified: someone could register another person's Gmail address first and keep access after the owner links Google.

`ADMIN_EMAILS` accounts skip storage limits. Only list an email whose account belongs to that person.

If you allow a new web address, add it to `CORS_ORIGINS` in `worker/wrangler.jsonc` and to the Google origins above.

---

## 3. Deploy the frontend

`frontend/.env.production` sets `VITE_API_URL` to the live Worker API. Run from `frontend/`:

```bash
npm run build
npx wrangler pages deploy dist --project-name daily-notes-os
```

---

## 4. Post-deploy checklist
- [ ] `GET /api/health` returns `200 OK`
- [ ] Sign up, create a note, add a checklist item, and refresh to verify it was saved
- [ ] Upload an image in the editor
- [ ] Open `/privacy.html` and verify the public Privacy Policy loads
- [ ] Test **Settings → Download JSON Backup** and **Settings → Delete My Account**
