# Mobile App Architecture & Release Guide

Study Room OS delivers a mobile experience using a **PWA-first, Capacitor-wrapped** strategy.

---

## 1. Progressive Web App (PWA)

### Implemented Features

- **Manifest:** `apps/web/app/manifest.ts` serves `/manifest.webmanifest` (`display: "standalone"`, `start_url: "/dashboard"`, dark `#0a0a0f` theme, shortcuts for **New Room** and **Study Cards**, maskable and standard PNG icons under `apps/web/public/icons/`).
- **Service Worker:** `apps/web/public/sw.js` handles:
  - Pre-caching `/offline`, `/study`, and app icons.
  - Stale-while-revalidate caching ONLY for `/_next/static/*` and `/icons/*`.
  - Network-first navigation with fallback to cached `/study` or `/offline`.
  - **Zero caching of `/api/*` or `/auth/*` responses.**
  - `push` and `notificationclick` Web Push handlers.
  - Update prompt (`"New version available — Reload"`) via `PwaManager.tsx`.
- **Offline Study:** `/study` caches due flashcards into IndexedDB (`lib/srs/offlineQueue.ts`) and queues offline reviews with a client-generated idempotent `reviewId`, automatically flushing when the browser returns online.
- **Mobile Polish:** Safe-area insets (`env(safe-area-inset-top/bottom)`), `100dvh` full-height layouts, `>= 16px` mobile inputs to avoid iOS Safari auto-zoom, Web Vibration haptics (`lib/mobile/haptics.ts`), and stylus/palm-aware canvas pointer handling (`CanvasWhiteboard.tsx`).

### Web Push Platform Notes

- **Android Chrome / Edge / Firefox:** Supports background Web Push immediately upon permission grant (no Home Screen install required).
- **iOS Safari:** Web Push (`Notification` + `PushManager`) requires **iOS 16.4+** AND the user must install the site to the Home Screen (**Share → Add to Home Screen**) first. `PwaManager.tsx` detects non-standalone iOS Safari and displays a dismissible installation guide.

---

## 2. Capacitor Native Store Wrapper

Capacitor wraps the deployed web application (`apps/web/capacitor.config.ts`) so 100% of Tiptap, tldraw/canvas, and LiveKit UI works without duplicating editors across React Native.

### Building an Android Debug APK

From `apps/web/`:

```bash
# 1. Install Capacitor core & Android platform tools (keep out of production web deploy if desired)
pnpm add @capacitor/core @capacitor/cli @capacitor/android @capacitor/app @capacitor/push-notifications

# 2. Point Capacitor at your staging or local emulator server URL
export CAPACITOR_SERVER_URL="https://your-staging-app.vercel.app"

# 3. Initialize Android platform & sync
npx cap add android
npx cap sync android
```

Merge `mobile/android/AndroidManifest.snippet.xml` permissions (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE_MICROPHONE`) and `/r/<slug>` App Link filters into `android/app/src/main/AndroidManifest.xml`, then build the debug APK:

```bash
cd android
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

### iOS Build & Audio Session Notes

```bash
npx cap add ios
npx cap sync ios
npx cap open ios
```

Merge `mobile/ios/Info.plist.snippet` (`NSMicrophoneUsageDescription`, `UIBackgroundModes` with `audio` + `remote-notification`, and `studyroomos://` URL scheme) into `ios/App/App/Info.plist`.

### App Store & Play Console Requirements

- **Privacy Labels:** Disclose Microphone / Audio Data (real-time LiveKit voice chat + optional break-time transcription with explicit per-session user consent) and Account Data (Email/profile for authentication).
- **Account Deletion:** Both Apple App Store and Google Play require in-app account deletion, already wired via `/settings` → `DELETE /api/me`.

---

## 3. Verification & Test Matrix

| Target                | Notes & Honest Status                                                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop Chrome / Edge | Manifest, SW registration, offline `/study` IndexedDB queue verified in static build + unit tests.                                                                                        |
| Android Chrome (PWA)  | `beforeinstallprompt` + Push handlers wired; physical Android installation & APK runtime require Android Studio / device (see `HUMAN_TODO.md`).                                           |
| iOS Safari / A2HS PWA | `viewport-fit=cover`, safe-area padding, `16px` input rule, and non-standalone iOS install guide implemented; iOS hardware testing requires macOS + Xcode / iPhone (see `HUMAN_TODO.md`). |
