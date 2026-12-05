# HUMAN_TODO.md — Human-Only Actions

This file tracks every task that requires human credentials, accounts, external dashboards, billing/store decisions, or physical device testing.

---

## 1. Accounts & API Keys ($0 Free Tiers)

Create or confirm the following accounts and collect keys:

1. **Supabase** (`https://supabase.com`)
   - Collect: Project URL (`NEXT_PUBLIC_SUPABASE_URL`), `anon` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`), `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`).
2. **LiveKit Cloud** (`https://cloud.livekit.io`)
   - Collect: WebSocket URL (`NEXT_PUBLIC_LIVEKIT_URL`), `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`.
3. **Groq Cloud** (`https://console.groq.com`)
   - Collect: `GROQ_API_KEY` (used for Whisper transcription, model `whisper-large-v3-turbo`).
4. **Google AI Studio** (`https://aistudio.google.com`)
   - Collect: `GEMINI_API_KEY` (used for session reports & flashcards, e.g. `AI_MODEL=gemini-2.5-flash`).
5. **Upstash Redis** (`https://console.upstash.com`, Free tier) — _Recommended for production serverless rate limiting_
   - Create a Redis database and collect `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
6. **Vercel** (`https://vercel.com`) — hosts `apps/web` (Root Directory: `apps/web`).
7. **Render** (`https://dashboard.render.com`) — hosts `apps/collab` via `render.yaml` (or another WebSocket host).
8. **Sentry** (`https://sentry.io`, optional) — for production error tracking in Phase G.

---

## 2. Supabase Configuration & Migrations

1. Run all SQL migrations in `supabase/migrations/` in order, or paste the consolidated `supabase/ALL_MIGRATIONS.sql` into the Supabase SQL Editor.
2. In **Authentication → Providers**:
   - Enable **Email** (Magic Link).
   - Enable **Anonymous Sign-Ins** (required for `/r/<slug>` "Continue as Guest").
   - (Optional) Enable **Google** OAuth.
3. In **Authentication → URL Configuration**:
   - Add `http://localhost:3000/auth/callback` and your production callback URL `https://<your-domain>/auth/callback` to **Redirect URLs**.
4. **Local RLS Integration Testing** (optional locally, enabled in GitHub Actions CI):
   - Neither `supabase` CLI nor `docker` is installed on the local development machine, so `apps/web/tests/integration/rls.test.ts` is skipped locally unless `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY`, and `SUPABASE_TEST_SERVICE_ROLE_KEY` are set.
   - To run RLS tests locally: install Docker Desktop + Supabase CLI (`npm i -g supabase`), run `supabase start && supabase db reset`, or create a throwaway Supabase test project and put its credentials in `apps/web/.env.test`.

---

## 3. Web Push VAPID Keys (Needed for Phase C)

Run locally once Phase C Web Push is configured:

```bash
npx web-push generate-vapid-keys
```

Add `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` to `.env.local` and Vercel env vars.

---

## 4. Production Environment Variables & Cron Secrets

- Set all variables from `.env.example` in **Vercel Project Settings → Environment Variables** and **Render → Environment**.
- Set `CRON_SECRET` when scheduled reminder crons are added in Phase C.

---

## 5. Custom Domain (Optional)

- Configure DNS on Vercel, update `NEXT_PUBLIC_APP_URL`, and add the custom domain's `/auth/callback` to Supabase Auth Redirect URLs.

---

## 6. Mobile Store Listings, Signing & Debug APK (Phase F — Human Decision & Cost)

- Decide whether to register for **Google Play Console** ($25 one-time) and/or **Apple Developer Program** ($99/year).
- Generate release keystore (Android) / provisioning profiles (iOS), privacy policy URL, and support email.
- Follow [`docs/mobile.md`](docs/mobile.md) with Android Studio / Xcode installed to build and sign `app-debug.apk` / release builds via Capacitor (`npx cap add android && npx cap sync android`).

---

## 7. Legal / Policy Review

- Review and approve the drafted Privacy Policy, Terms of Service, and `SECURITY.md` before public launch.

---

## 8. Real-Device & Multi-Network Verification

- Test on at least one Android device, one iPhone (Safari + installed PWA), and across two separate networks / time zones once deployed.
