# Production Deployment Guide (Web + Backend + Cloud Storage)

## Recommended Stack
- **Web Frontend**: **Cloudflare Pages** — Live at `https://daily-notes-dxf.pages.dev`
- **Backend API**: **Cloudflare Workers** (`worker/`) — Live at `https://daily-notes-api.venketesh2356.workers.dev` (with **Railway** Express + PostgreSQL kept in `backend/` as an optional self-hosted alternative)
- **Database**: **Cloudflare D1** (`daily-notes-db`, zero cold starts, \$0/month free tier)
- **Cloud Storage (Images/PDFs)**: **Cloudflare R2** (S3-compatible, zero egress fees, 10 GB/month free)

---

## 1️⃣ Deploy Backend & PostgreSQL on Railway

1. Push this repository to GitHub.
2. In **https://railway.app**, click **New Project → Deploy from GitHub repo** and select `daily-notes`.
3. Set the service **Root Directory** to `backend` (build command: `npm run build`, start command: `npm start`).
4. Click **Add → PostgreSQL** inside the same Railway project (`DATABASE_URL` is auto-injected).
5. Add these environment variables in Railway **Variables**:
   ```env
   NODE_ENV=production
   JWT_SECRET=<long-random-64-char-secret>
   CORS_ORIGINS=https://your-app.pages.dev,https://your-app.netlify.app
   ```
   *(Mobile Capacitor origins `capacitor://localhost`, `https://localhost`, and `http://localhost` are already allowed by default in `backend/src/index.ts`.)*
6. Verify your live backend URL:
   ```bash
   curl https://your-project.up.railway.app/api/health
   ```
   It should return `{"status":"ok",...}`.

---

## 2️⃣ Set Up Cloud Storage (Cloudflare R2) for Image Uploads

1. In the **Cloudflare Dashboard → R2 Object Storage**, create a bucket (e.g. `daily-notes-media`).
2. Enable public access on the bucket via either:
   - a custom domain (`https://cdn.yourdomain.com`), **or**
   - Cloudflare's `r2.dev` public URL.
3. Under **R2 → Manage R2 API Tokens**, create an API token with **Object Read & Write** permissions for that bucket.
4. Add a **CORS Policy** on your R2 bucket so browsers and mobile apps can upload directly via presigned `PUT` URLs:
   ```json
   [
     {
       "AllowedOrigins": [
         "http://localhost:5173",
         "https://your-app.pages.dev",
         "https://your-app.netlify.app",
         "capacitor://localhost",
         "https://localhost"
       ],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["Content-Type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
5. Add these environment variables to Railway:
   ```env
   R2_ACCOUNT_ID=<your-cloudflare-account-id>
   R2_ACCESS_KEY_ID=<your-r2-access-key>
   R2_SECRET_ACCESS_KEY=<your-r2-secret-key>
   R2_BUCKET_NAME=daily-notes-media
   R2_PUBLIC_URL=https://cdn.yourdomain.com
   ```

---

## 3️⃣ Deploy Web Frontend

### Option A: Cloudflare Pages (Recommended)
1. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select your repo.
2. Build settings:
   - **Root directory**: `frontend`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Environment variables:
   - `VITE_API_URL` = `https://your-project.up.railway.app/api`
4. Deploy! Note that `/privacy.html` and `/manifest.json` are served automatically from `frontend/public/`.

### Option B: Netlify
1. Update `frontend/netlify.toml` with your Railway URL (or set `VITE_API_URL` in Netlify UI).
2. Connect GitHub repo with **Base directory** `frontend`, **Build command** `npm run build`, **Publish directory** `dist`.

---

## 4️⃣ Post-Deploy Checklist
- [ ] `GET /api/health` returns `200 OK`
- [ ] Sign up, create a note, add a checklist item, and refresh to verify PostgreSQL persistence
- [ ] Upload an image in the editor (`Image` toolbar icon → `Upload File (R2)`)
- [ ] Open `https://your-web-domain/privacy.html` and verify the public Privacy Policy loads
- [ ] Test **Settings → Download JSON Backup** and **Settings → Delete My Account**
