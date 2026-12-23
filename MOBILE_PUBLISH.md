# Mobile App Publishing Guide (iOS & Android via Capacitor)

Your `frontend/` workspace is pre-configured with `capacitor.config.json`, mobile safe-area navigation (`MobileBottomNav`), PWA metadata, and a public Privacy Policy (`/privacy.html`).

---

## 1. Prerequisites
- **Production Backend Deployed**: The Cloudflare Worker API is live at `https://daily-notes-api.venketesh2356.workers.dev/api`.
- **Node.js 20+**
- **For Android**: Android Studio + SDK (Google Play Console account: \$25 one-time fee)
- **For iOS**: macOS + Xcode (Apple Developer Program account: \$99/year)

---

## 2. Initialize Capacitor in `frontend/`

Run these commands from `/Users/kvenketesh/daily-notes/frontend`:

```bash
npm install @capacitor/core @capacitor/cli
npm install @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
```

*(Note: `capacitor.config.json` is already present with `appId: "com.dailynotes.app"`, `appName: "Daily Notes"`, and `webDir: "dist"`.)*

---

## 3. Build & Sync Production Web Bundle to Mobile

`frontend/.env.production` should point to the live Cloudflare Worker API:

```env
VITE_API_URL=https://daily-notes-api.venketesh2356.workers.dev/api
```

Then build and sync whenever you update frontend code:

```bash
cd /Users/kvenketesh/daily-notes/frontend
npm run build
npx cap sync
```

Verify `CORS_ORIGINS` in `worker/wrangler.jsonc` includes:
- `capacitor://localhost` (iOS)
- `https://localhost` (Android)
- `http://localhost`

*(All three are already included.)*

---

## 4. Test on Simulators / Emulators

- **Android Studio**:
  ```bash
  npx cap open android
  ```
  Click **Run** to test on an Android emulator or physical USB device.

- **Xcode (iOS)**:
  ```bash
  npx cap open ios
  ```
  Select your signing team under **Signing & Capabilities** and run on an iPhone simulator or device.

---

## 5. Optional: Native Push Notifications for Reminders (FCM HTTP v1)

The website and installed web app already get reminders while closed (`worker/src/push.ts`). The Capacitor app does not; for that:
1. Install `@capacitor/push-notifications` (`npx cap sync`).
2. Create a Firebase project and download `google-services.json` (Android) and `GoogleService-Info.plist` (iOS, with APNs key uploaded to Firebase).
3. Send pushes from the Cloudflare Worker by calling the **FCM HTTP v1** REST API with `fetch`.

---

## 6. Store Submission Checklist

### Apple App Store (App Store Connect)
1. Archive in Xcode (`Product → Archive`) and upload to App Store Connect.
2. **Privacy Policy URL**: `https://your-web-domain/privacy.html` (already included in `frontend/public/privacy.html`).
3. **In-App Account Deletion**: Already built in via **Settings → Danger Zone → Delete My Account** (strictly required by Apple Guideline 5.1.1(v)).
4. Provide a demo test account email/password in App Review Notes.

### Google Play Console
1. In Android Studio: **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**.
2. Upload the `.aab` to a **Closed Testing** track first (required for new personal developer accounts), then promote to **Production**.
3. Complete the **Data Safety** form and link `https://your-web-domain/privacy.html`.
