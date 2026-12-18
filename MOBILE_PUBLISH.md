# Mobile App Publishing Guide (iOS & Android via Capacitor)

Your `frontend/` workspace is pre-configured with `capacitor.config.json`, mobile safe-area navigation (`MobileBottomNav`), PWA metadata, and a public Privacy Policy (`/privacy.html`).

---

## 1. Prerequisites
- **Production Backend Deployed**: Have your HTTPS Railway API URL ready (e.g. `https://api.yourdomain.com/api`).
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

Create `frontend/.env.production` pointing to your live Railway API:

```env
VITE_API_URL=https://your-project.up.railway.app/api
```

Then build and sync whenever you update frontend code:

```bash
cd /Users/kvenketesh/daily-notes/frontend
npm run build
npx cap sync
```

Verify CORS on Railway includes:
- `capacitor://localhost` (iOS)
- `https://localhost` (Android)
- `http://localhost`

*(All three are already included in `backend/src/index.ts` `defaultOrigins`.)*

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

Browser reminder polling works while the app is open. For background mobile push notifications:
1. Install `@capacitor/push-notifications` (`npx cap sync`).
2. Create a Firebase project and download `google-services.json` (Android) and `GoogleService-Info.plist` (iOS, with APNs key uploaded to Firebase).
3. On your Express backend, use `firebase-admin >= 14.5.0` (uses the modern **FCM HTTP v1** API — avoids all legacy Instance ID APIs deprecated in 2027).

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
