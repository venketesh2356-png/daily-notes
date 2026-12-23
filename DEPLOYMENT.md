# Production Deployment Guide (Cloudflare)

## Stack
- **Web frontend**: Cloudflare Pages (`frontend/`), live at `https://daily-notes-os.pages.dev`
- **API**: Cloudflare Workers (`worker/`), live at `https://daily-notes-api.venketesh2356.workers.dev`
- **Database**: Cloudflare D1 (`daily-notes-db`)
- **File storage**: Cloudflare R2 (`daily-notes-storage`)

Bindings, the hourly cron and non-secret variables live in `worker/wrangler.jsonc`.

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
```

`ADMIN_EMAILS` accounts skip storage limits. The app does not verify email addresses, so only list an email that already has an account.

If you allow a new web address, add it to `CORS_ORIGINS` in `worker/wrangler.jsonc`.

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
