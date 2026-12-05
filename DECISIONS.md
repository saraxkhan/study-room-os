# DECISIONS.md — Architecture & Technical Decisions

Short ADR-style log of non-obvious decisions, trade-offs, and rejected alternatives.

---

### ADR-001: Single Report Status Vocabulary (`pending` → `processing` → `ready` | `failed`)

- **Date:** 2026-12-05 (Phase A)
- **Context:** `0001_init.sql` constrains `session_reports.status` to `('pending', 'processing', 'ready', 'failed')`, and `types.ts` defines `ReportStatus` identically. However, `report/generate/route.ts` wrote `'completed'` (with `as unknown as ReportStatus`) and `SessionReportModal.tsx` checked `'completed'`.
- **Decision:** Standardize strictly on `'ready'` across DB, API, types, and UI; remove `as unknown as` casts.
- **Alternatives rejected:** Altering the DB check constraint to `'completed'` (unnecessary migration churn and contradicts spec §6.1 & §8.5).

### ADR-002: Await Report Generation in `/end` + Atomic Lock + Member Retry Endpoint

- **Date:** 2026-12-05 (Phase A)
- **Context:** Previously, `POST /api/sessions/[sessionId]/end` fired an un-awaited self-`fetch` to `/api/sessions/[sessionId]/report/generate` using `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>` over HTTP. On Vercel serverless, un-awaited background `fetch` calls are terminated once the response flushes, and passing the service role key over an HTTP call is unnecessary risk.
- **Decision:** Extract report generation into server-side `lib/ai/report.ts` (`generateReportForSession`), **await** it directly inside `POST /api/sessions/[sessionId]/end` (`maxDuration = 60`), and use an atomic SQL lock (`UPDATE session_reports SET status = 'processing' WHERE session_id = $1 AND status IN ('pending', 'failed') RETURNING *`). Add `GET /api/sessions/[sessionId]/report` (fetch report + flashcards) and `POST /api/sessions/[sessionId]/report` (member-authenticated retry for `pending`/`failed` reports). Keep `/report/generate` removed or delegated cleanly so no HTTP service-key self-call remains.
- **Alternatives rejected:** Postgres-backed queue + cron (adds polling latency and Vercel Hobby cron frequency limits; awaiting inside `maxDuration = 60` with map-reduce truncation fits free-tier limits cleanly, and retry handles transient failures).

### ADR-003: Generate Reports for Any Ended Session With Inputs (Transcript, Notes, or Board)

- **Date:** 2026-12-05 (Phase A)
- **Context:** Previously, `session_reports` was only created when `session.transcription_on === true`, ignoring notes and whiteboard content.
- **Decision:** Create a `session_reports` row for every ended session. If transcript segments, notes text, and whiteboard labels are all empty, immediately mark `status = 'ready'` with a friendly `"Nothing to summarize — no transcript, notes, or whiteboard content was captured during this session."` summary without calling the LLM. Otherwise, run `generateReportForSession` using all available inputs (including speaker display names, never emails).
- **Alternatives rejected:** Skipping report creation when transcription is off (breaks spec §8.5 and Phase A task 3).

### ADR-004: Provider-Agnostic `lib/ai/llm.ts` Wrapper (Gemini Default) & Removing Dead SDKs

- **Date:** 2026-12-05 (Phase A)
- **Context:** `apps/web/package.json` included `@anthropic-ai/sdk` and `openai`, neither of which was used anywhere in the codebase (Gemini is used for reports, Groq REST API for Whisper transcription).
- **Decision:** Implement `generateJson<T>({ system, user, schema, timeoutMs })` in `lib/ai/llm.ts` using `@google/genai` (with optional OpenAI-compatible/Groq LLM fallback if configured later), strict JSON mode, fence stripping, Zod validation, and **one** repair retry appending the validation error. Remove unused `@anthropic-ai/sdk` and `openai` dependencies from `apps/web/package.json`.
- **Alternatives rejected:** Keeping unused SDKs (bloats install/lockfile and misleads contributors).

### ADR-005: Graceful Degradation When AI / LiveKit Keys Are Absent

- **Date:** 2026-12-05 (Phase A)
- **Context:** `env.server.ts` hard-required `GROQ_API_KEY`, `GEMINI_API_KEY`, `TRANSCRIBE_MODEL`, and `AI_MODEL` at import time, crashing the app if AI keys were missing.
- **Decision:** Make `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `TRANSCRIBE_MODEL` (default `'whisper-large-v3-turbo'`), `AI_MODEL` (default `'gemini-2.5-flash'`), `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` optional in `env.server.ts`. Routes requiring missing keys return `503 { error: 'Feature not configured' }`. Expose non-secret capability flags via `GET /api/capabilities` (or server props) so UI cleanly disables unconfigured features.
- **Alternatives rejected:** Hard-crashing at module load (violates $0 graceful-degradation rule).

### ADR-006: Rate Limiter Interface (`MemoryRateLimiter` + `UpstashRateLimiter`)

- **Date:** 2026-12-05 (Phase A)
- **Context:** `lib/rateLimit.ts` used a process-local `Map`, which does not share state across Vercel serverless invocations.
- **Decision:** Define an async `RateLimiter` interface (`check(key, limit, windowMs)`) with `MemoryRateLimiter` (dev/tests) and `UpstashRateLimiter` (zero-dependency `fetch` against Upstash Redis REST `/pipeline` endpoint, using sliding-window or fixed-window INCR+PEXPIRE). Automatically select `UpstashRateLimiter` when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, falling back to `MemoryRateLimiter` otherwise (no extra npm dependency needed).
- **Alternatives rejected:** Adding `@upstash/ratelimit` + `@upstash/redis` packages (unnecessary when 25 lines of REST `fetch` achieves the exact same atomic INCR+PEXPIRE pipeline).

### ADR-007: Whiteboard Yjs Sync + Canvas Fallback (`NEXT_PUBLIC_WHITEBOARD=fallback`)

- **Date:** 2026-12-05 (Phase A)
- **Context:** `useYjsStore.ts` had a stubbed no-op `useEffect` (`// omitted full sync implementation for brevity`), meaning tldraw did not sync over Yjs at all. Also, `Whiteboard.tsx` used `provider as any` and had no fallback or error boundary.
- **Decision:**
  1. Implement real bidirectional Yjs `Y.Map<TLRecord>` sync + Yjs Awareness cursor/presence sync in `lib/yjs/useYjsStore.ts` (handling origin tagging to avoid echo loops, store `listen` diffs, and `Y.Map` `observe` events).
  2. Implement `CanvasWhiteboard.tsx` storing strokes/shapes/text in `doc.getArray('canvas-elements')` rendered onto an HTML5 `<canvas>` (pen, eraser, rectangle, text, undo, clear), activated via `NEXT_PUBLIC_WHITEBOARD=fallback` OR when a runtime ErrorBoundary catches a tldraw crash and the user clicks "Switch to Simple Canvas".
- **Alternatives rejected:** Leaving tldraw unsynced (breaks core collaboration promise).

### ADR-008: Phase B Room Settings, Action Item Persistence, and Undo Review

- **Date:** 2026-12-05 (Phase B)
- **Context:** Owner settings require rotating invite slugs without leaking update access to members, `/report/[sessionId]` requires per-user checkable action items, and `/study` needs per-room filtering + undo last rating.
- **Decision:**
  1. Add `rotate_room_slug(p_room_id)` (`security definer`, owner-checked) and `members_remove_owner` RLS policy in `20261205000100_phase_b_room_settings_and_actions.sql`.
  2. Store per-user action item checks in `session_action_checks` with RLS scoped to `user_id = auth.uid()` and room membership.
  3. Extend `get_due_cards` with optional `p_room_id` and `p_session_id` (`default null`) so `/study` uses one SQL source of truth across all rooms, one room, or one session.
  4. Support undo in `/study` by returning `previousProgress` from `/api/flashcards/review` and restoring it via `/api/flashcards/restore`.
- **Alternatives rejected:** Client-only `localStorage` for action items (doesn't sync across devices); separate RPCs for room-filtered due cards (duplicates due-date query logic).

### ADR-009: Phase C Global Friend Presence via Heartbeat Table + Web Push (`web-push`)

- **Date:** 2026-12-05 (Phase C)
- **Context:** Showing online/studying status across all friends should not open a Supabase Realtime Presence channel per friend (which would quickly exhaust free-tier connection/message quotas). Also, scheduled session reminders and room invites need standard Web Push delivery.
- **Decision:**
  1. Use `user_presence` updated by a 60s visibility-aware client heartbeat (`POST /api/presence`), queried with RLS (`are_friends` + `show_activity = true` + not blocked) and watched on a single filtered Realtime channel.
  2. Add `web-push` (justified: standard RFC 8030 VAPID encryption without implementing ECDH/AES-GCM cryptography by hand) in `lib/push/sendPush.ts`, respecting quiet hours and automatically removing `410` expired subscriptions.
  3. Store the Shared Session To-Do list inside the room's existing `notes` Y.Doc (`doc.getArray('session-todos')`), inheriting Hocuspocus auth and `room_documents` persistence without extra DB migrations.
- **Alternatives rejected:** Per-friend Realtime Presence channels (O(N) sockets); custom VAPID crypto implementation (error-prone).

### ADR-010: Phase D Study Engine — REST Multi-Provider LLM, Cost Guard, Custom SVG Charts, and Room Material Sync

- **Date:** 2026-12-05 (Phase D)
- **Context:** Phase D adds an optional multi-provider LLM router, daily quota cost caps, study analytics charts, room PDF/image materials, and live MCQ quizzes without inflating client bundle size or violating `$0` free-tier constraints.
- **Decision:**
  1. Keep Gemini 2.5 Flash as the default provider and support Groq, OpenAI, and Anthropic via minimal `fetch` REST adapters in `lib/ai/llm.ts` instead of re-adding heavy provider SDK packages.
  2. Enforce `AI_DAILY_USER_CAP` and `AI_DAILY_ROOM_CAP` in `ai_usage_daily` (`checkAndRecordAiUsage`, service-role only) across session reports, quizzes, and the Study Assistant, tripping `AiQuotaError` (`429`) before any paid LLM request runs.
  3. Build `AnalyticsCharts.tsx` with responsive SVG visualizations instead of pulling in heavy charting libraries (`recharts`/`chart.js`), keeping client bundles small.
  4. Store room study materials (`room_files` metadata + `room-files` Storage bucket with `10 MB` per-file cap) and sync viewer page/material selection over a Supabase Realtime Broadcast channel (`room:${roomId}:materials`) so all members view the same slide/page in real time; defer `pdfjs-dist` worker bundling to keep initial bundle minimal (browser native `<iframe src={signedUrl}>` renders PDFs natively).
- **Alternatives rejected:** Re-adding OpenAI/Anthropic SDKs (bundle/dependency bloat); bundling `pdfjs-dist` worker assets on Vercel Hobby without need; Chart.js/Recharts dependency overhead.

### ADR-011: Phase E Calm Engagement, Self-Hosted Web Audio Ambient Soundscapes & Zero-Rewrite i18n

- **Date:** 2026-12-05 (Phase E)
- **Context:** Phase E requires optional ambient soundscapes without copyright/licensing exposure, an opt-in friends-only leaderboard, dark/light/warm themes with reduced motion, and `en`/`hi` internationalization without breaking `/r/<slug>` invite URLs or Supabase OAuth redirects.
- **Decision:**
  1. Generate rain, white noise, brown noise, and a gentle warm chord pad locally via the browser Web Audio API (`AmbientSoundPanel.tsx`), ensuring 100% self-hosted original synthesis, zero audio royalties/licensing dependencies, and zero audio leaked onto LiveKit voice tracks.
  2. Enforce leaderboard privacy inside SQL (`get_friends_weekly_leaderboard()` `security definer` RPC), requiring both the caller and each returned friend to have `leaderboard_opt_in = true`, an accepted non-blocked friendship, and `show_activity = true`.
  3. Implement `en` + `hi` translations via an `I18nProvider` dictionary context + `<html lang>` switching and RTL-safe CSS logical properties (`insetInlineStart`, flex gaps) instead of URL-prefix locale routing (`/en/...`, `/hi/...`), keeping invite links (`/r/<slug>`), friend links (`/f/<token>`), and OAuth callbacks uniform across locales.
- **Alternatives rejected:** Bundling third-party MP3 ambient audio files (licensing risk & asset bloat); URL-prefix i18n middleware rewrites (breaks compact `/r/<slug>` sharing UX).

### ADR-012: Phase F PWA-First Strategy & Capacitor Store Wrapper

- **Date:** 2026-12-05 (Phase F)
- **Context:** Study Room OS needs installability on mobile devices, offline flashcard review, Web Push delivery on PWAs, and an eventual Android/iOS store build without rewriting complex web canvas/CRDT/WebRTC modules.
- **Decision:**
  1. Implement an explicit, transparent Service Worker (`apps/web/public/sw.js`) alongside Next.js `app/manifest.ts` rather than wrapping Next 15 Webpack with Workbox plugins (`next-pwa` has frequent Next 15 App Router incompatibilities). The worker explicitly bypasses `/api/*`, `/auth/*`, and external Supabase/LiveKit origins so authenticated data is never stale-cached.
  2. Build an IndexedDB due-card cache + `pending_reviews` queue (`lib/srs/offlineQueue.ts`) paired with idempotent `reviewId` deduplication on `POST /api/flashcards/review`.
  3. Wrap the web app using **Capacitor** (`apps/web/capacitor.config.ts`) rather than React Native / Expo so Tiptap + Yjs, tldraw / HTML5 Canvas, and LiveKit room controls work with 100% shared code.
- **Alternatives rejected:** Rewriting the entire client in React Native / Expo (massive maintenance fork of rich editors, whiteboard, and LiveKit UI); Workbox webpack plugins incompatible with Turbopack/Next 15 defaults.

### ADR-013: Phase G Collab Cold-Start UX, Yjs Snapshot Compaction & PII-Scrubbed Telemetry

- **Date:** 2026-12-05 (Phase G)
- **Context:** Render Free collab instances sleep after ~15 minutes of inactivity, long-running rooms accumulate Yjs update tombstones in `room_documents.state`, and production logging/error telemetry must never leak transcripts, emails, or Supabase tokens.
- **Decision:**
  1. Compact Yjs binary snapshots on write via `compactYjsState()` (re-applying updates through a garbage-collecting `Y.Doc`) in `apps/collab/src/index.ts`, with warning/critical thresholds at 512 KB and 2 MB.
  2. Add exponential backoff health probing (`lib/retry.ts` + `useYDoc.ts`) that detects cold starts after 1.5s and shows `"Waking up the room workspace…"` with live elapsed progress instead of failing silently.
  3. Implement lightweight structured logging (`lib/logger.ts`) and optional Sentry Store reporting (`lib/telemetry/errorReporter.ts`) with recursive PII key/email redaction, dynamically loading heavy `tldraw` bundles via `next/dynamic`.
- **Alternatives rejected:** Installing heavy `@sentry/nextjs` build plugins when Sentry is optional (`$0` clean-boot guarantee); external keep-alive loops violating Render ToS idle-sleep policy.
