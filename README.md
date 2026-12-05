# Study Room OS

**Study with friends, even when you're not in the same city.**

A calm, collaborative virtual study platform built with **Next.js 15**, **Supabase**, **Yjs + Hocuspocus**, **LiveKit**, and **PWA + Capacitor** — architected to deploy end-to-end on `$0` free tiers.

## Features

- **Synced Study Rooms:** Real-time Tiptap collaborative notes + tldraw/HTML5 shared whiteboard (`apps/collab`), server-authoritative Pomodoro timer (`room_timers`), break-only LiveKit voice chat + focus auto-mute, persistent room chat, shared to-do list, and synced PDF/image materials.
- **Consent-First AI & Spaced Repetition:** Break-only Groq Whisper audio transcription, structured Gemini session reports & concept graphs, review-before-save draft flashcards, live Realtime MCQ quizzes, AI cost-guard caps, SM-2 scheduler with leech detection, 200+ card CSV/Anki TSV import, full-text search, and study analytics.
- **Long-Distance Social Layer:** Handles, time-zone scheduling with `.ics` export, friends-only presence heartbeat, 1:1 Duo rooms, Web Push reminders, streaks with freezes, opt-in friends leaderboard, XP/achievements, self-hosted Web Audio ambient soundscapes, `en`/`hi` i18n, and offline PWA flashcard review.

## Quick Start (Under 15 Minutes)

1. **Install dependencies** (Node `22` / `.nvmrc`, `pnpm@9`):
   ```bash
   pnpm install
   ```
2. **Configure environment variables:**
   - Copy `.env.example` → `apps/web/.env.local` and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
   - Copy collab env vars (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `COLLAB_PORT=1234`) → `apps/collab/.env`.
   - Optional services (`GEMINI_API_KEY`, `GROQ_API_KEY`, `LIVEKIT_*`, `UPSTASH_REDIS_*`, `VAPID_*`, `SENTRY_DSN`) degrade cleanly when omitted.
3. **Apply Postgres schema:**
   - Paste `supabase/ALL_MIGRATIONS.sql` into your Supabase SQL Editor (or run migrations chronologically).
   - Enable **Email** and **Anonymous** providers in Supabase Auth.
4. **Run dev servers:**
   ```bash
   pnpm dev
   ```

## Scripts

- `pnpm security:check` — blocks accidental client imports of service keys or `supabase/admin`
- `pnpm typecheck` / `pnpm lint` / `pnpm format:check` — strict workspace checks
- `pnpm test` — Vitest unit tests + RLS integration suite (`SUPABASE_TEST_URL`)
- `pnpm build` — production build (`apps/collab` + `apps/web`)
- `node scripts/build-migrations.mjs` — regenerate `supabase/ALL_MIGRATIONS.sql`
- `node scripts/load-sanity.mjs` — concurrent `/api/health` + collab `/health` latency check

## Documentation

- [`docs/architecture.md`](./docs/architecture.md) — Topology, Mermaid diagram & invariants
- [`docs/api.md`](./docs/api.md) — HTTP REST endpoints & auth/rate-limit guarantees
- [`docs/data-model.md`](./docs/data-model.md) — Tables, migrations, RLS & RPC summary
- [`docs/mobile.md`](./docs/mobile.md) — PWA installation, offline queue & Capacitor APK/iOS guide
- [`docs/runbook.md`](./docs/runbook.md) — Deploy, rollback, backup/restore, key rotation & free-tier ceilings
- [`docs/safety.md`](./docs/safety.md) & [`SECURITY.md`](./SECURITY.md) — Trust, safety & threat model
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) & [`DECISIONS.md`](./DECISIONS.md) — Contribution rules & ADRs
