# PROGRESS.md — Study Room OS Execution Log

Tracks progress across Phases A–G per `MASTER_PROMPT.md`.

---

## Phase A — Audit, Stabilize, Make the Build Trustworthy (Completed — 2026-12-05)

### What Shipped

- **Audit & Living Docs:** `MASTER_PROMPT.md`, `AUDIT.md`, `DECISIONS.md`, `HUMAN_TODO.md`, `SECURITY.md`, `PROGRESS.md`
- **Report Pipeline & AI Wrapper:**
  - `apps/web/lib/ai/llm.ts` (`generateJson`, `stripJsonFences`, typed `AiError` hierarchy, 1-retry validation repair, timeout)
  - `apps/web/lib/ai/report.ts` (`generateReportForSession` with atomic `pending|failed -> processing` lock, transcript segments + speaker display names, Yjs notes fallback, map-reduce for long transcripts, empty-input `ready` state)
  - `apps/web/app/api/sessions/[sessionId]/end/route.ts` (awaits `generateReportForSession` directly; removed insecure self-fetch with service key)
  - `apps/web/app/api/sessions/[sessionId]/report/route.ts` (`GET` report + flashcards, `POST` rate-limited member retry returning `409` on conflict)
  - Deleted `apps/web/app/api/sessions/[sessionId]/report/generate/route.ts` and removed unused `@anthropic-ai/sdk` and `openai` dependencies
  - `apps/web/components/room/SessionReportModal.tsx` (standardized on `'ready'` status + retry button), `apps/web/components/room/ConsentDialog.tsx` (accurate Groq Whisper copy)
- **Env & Rate Limiting:**
  - `apps/web/lib/env.server.ts` & `apps/web/lib/env.ts` (AI, LiveKit, Upstash keys optional; `NEXT_PUBLIC_WHITEBOARD` option)
  - `apps/web/app/api/capabilities/route.ts`, `apps/web/components/room/VoicePanel.tsx`, `apps/web/app/api/livekit/token/route.ts` (fixed double `parseJson` bug + `503`), `apps/web/app/api/sessions/[sessionId]/transcribe/route.ts` (`503` when unconfigured)
  - `apps/web/lib/rateLimit.ts` (`RateLimiter` interface with `MemoryRateLimiter` + `UpstashRateLimiter`)
  - Aligned `.env.example`, `DEPLOY.md`, and `README.md`
- **Collaboration & Whiteboard Stability:**
  - `apps/web/components/room/RoomLayout.tsx` (keeps both `NotesEditor` and `Whiteboard` mounted across tab switches)
  - `apps/web/lib/yjs/useYjsStore.ts` (real bidirectional `Y.Map<TLRecord>` + `provider.awareness` cursor sync, zero `any`)
  - `apps/web/components/room/CanvasWhiteboard.tsx` & `apps/web/components/room/Whiteboard.tsx` (`ErrorBoundary` + `NEXT_PUBLIC_WHITEBOARD=fallback` canvas mode)
- **Security, Tests & CI:**
  - `apps/web/next.config.ts` (CSP and security headers)
  - `scripts/check-security.mjs` + `pnpm security:check`
  - `.github/workflows/ci.yml` + `apps/web/playwright.config.ts`
  - `apps/web/tests/fixtures/session-transcript.json`, `apps/web/tests/unit/llm.test.ts`, `apps/web/tests/unit/rate-limit.test.ts`, updated `apps/web/tests/unit/report-generation.test.ts` and `apps/web/tests/unit/transcribe.test.ts`
  - Expanded `apps/web/tests/integration/rls.test.ts` to cover all 12 tables, `daily_focus`, `join_room`, and `resolve_room_slug`

### Acceptance Criteria

- ✅ `pnpm typecheck && pnpm lint && pnpm test && pnpm build` + `pnpm format:check` + `pnpm security:check` all pass (`apps/collab`: 7/7 tests; `apps/web`: 61/61 unit tests).
- ✅ Seeded transcript fixture produces a `ready` report with inserted flashcards and transcript-aware prompt (`tests/unit/report-generation.test.ts`).
- ✅ Failing LLM sets `failed` status with user-safe message and working retry (`tests/unit/report-generation.test.ts`).
- ✅ Missing AI/LiveKit keys degrade cleanly with `503` and disabled UI (`tests/unit/llm.test.ts`, `tests/unit/transcribe.test.ts`, `/api/capabilities`).
- ⚠️ RLS integration tests expanded for every table, but skipped locally (`6 skipped`) because `supabase` CLI and `docker` are not installed on this machine (CI workflow included; see `HUMAN_TODO.md`).

### Commands to Verify Locally

```bash
pnpm security:check && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

---

## Phase B — Finish the v1 Spec (Completed — 2026-12-05)

### What Shipped

- **Migrations & Types:**
  - `supabase/migrations/20261205000100_phase_b_room_settings_and_actions.sql` (`rotate_room_slug`, `members_remove_owner` policy, `session_action_checks` table + RLS, `get_due_cards` optional `p_room_id` / `p_session_id`)
  - `scripts/build-migrations.mjs` + regenerated `supabase/ALL_MIGRATIONS.sql`
  - Updated `apps/web/lib/supabase/types.ts`
- **Room Shell, Mobile Layout & Controls:**
  - `apps/web/components/room/RoomLayout.tsx` (3-pane `react-resizable-panels` with `localStorage` persistence, Split View keeping both editors mounted, footer status strip, `<768px` mobile layout with pinned compact timer & 5-tab bottom bar)
  - `apps/web/components/room/TopBar.tsx`, `SessionControls.tsx`, `RoomSettingsDialog.tsx`, `CommandPalette.tsx` (`cmdk` `Ctrl/Cmd+K`)
  - `apps/web/components/room/TimerHud.tsx` (phase chime + mute + `aria-live="polite"` + compact mode)
  - `apps/web/lib/rooms/useRoomPresence.ts`, `PresenceList.tsx` (`PresenceStack` speaking rings)
  - `apps/web/components/room/VoicePanel.tsx` (input device picker, automatic per-member `ConsentDialog` on transcription sessions, red-dot Transcribing badge, Stop my transcription, break-only 30s capture)
  - `apps/web/components/room/NotesEditor.tsx` ("Today" date button, debounced `note_edited` events) & `Whiteboard.tsx` (debounced `board_edited` events, label extraction)
  - `apps/web/components/room/ActivityFeed.tsx` & `RoomStats.tsx`
- **APIs & Pages:**
  - `apps/web/app/api/rooms/[roomId]/route.ts`, `rotate-invite/route.ts`, `members/[userId]/route.ts`, `activity/route.ts`
  - `apps/web/app/api/sessions/[sessionId]/actions/route.ts`, `apps/web/app/api/flashcards/restore/route.ts`, updated `flashcards/review/route.ts`
  - `apps/web/app/report/[sessionId]/page.tsx` + `ReportView.tsx` + `ConceptGraph.tsx`
  - `apps/web/app/room/[roomId]/replay/[sessionId]/page.tsx` + `SessionReplay.tsx`
  - `apps/web/app/study/page.tsx` (room filter, undo, due/learned/total counters, session summary)
  - `apps/web/app/dashboard/page.tsx`, `CreateRoomDialog.tsx`, `JoinWithCodeForm.tsx`, `UserHeatmap.tsx` (10-min `qualifyingDays`)
  - `apps/web/app/page.tsx`, `robots.ts`, `sitemap.ts`, `opengraph-image.tsx`, `not-found.tsx`, `error.tsx`, `loading.tsx` skeletons, UI primitives (`skeleton.tsx`, `empty-state.tsx`, `sheet.tsx`)
- **Tests:** `apps/web/tests/unit/phase-b-helpers.test.ts` + updated `apps/web/tests/e2e/room.spec.ts`

### Acceptance Criteria

- ✅ `pnpm security:check && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build` all pass (`apps/collab`: 7/7, `apps/web`: 65/65 unit tests).
- ✅ Pure helpers (`aggregateRoomStats`, `parseInviteSlug`, `formatActivityLabel`, `computeStudySummary`) unit-tested.
- ⚠️ Live two-browser + 360×640 Playwright run against real Supabase/LiveKit requires running Supabase + collab + LiveKit credentials (`E2E_ROOM_SLUG` env; added to `HUMAN_TODO.md`).

---

## Phase C — The Long-Distance Social Layer (Completed — 2026-12-05)

### What Shipped

- **Migrations & Types:**
  - `supabase/migrations/20261205000200_phase_c_social_layer.sql` (`profiles` handle/timezone/bio/tags/pronouns/show_activity/weekly_goal_minutes/streak_freezes; `friendships`, `friend_links`, `user_presence`, `room_invites`, `room_bans`, updated `join_room` & `resolve_room_slug`, `accept_friend_link`, `scheduled_sessions`, `scheduled_session_rsvps`, `scheduled_reminder_logs`, `room_messages`, `notifications`, `notification_prefs`, `push_subscriptions`, `user_reports`, Realtime publication, and `avatars` storage bucket + RLS)
  - Regenerated `supabase/ALL_MIGRATIONS.sql` and updated `apps/web/lib/supabase/types.ts`
- **Identity, Friends, Presence & Invites:**
  - `apps/web/app/settings/page.tsx` + `ProfileSettingsForm.tsx` (handle, timezone auto-detect, avatar upload, privacy toggle, notification prefs, guest email upgrade, JSON export `/api/me/export`, account deletion `DELETE /api/me`)
  - `apps/web/app/f/[token]/page.tsx`, `FriendsPanel.tsx`, `NotificationBell.tsx`, `PresenceHeartbeat.tsx`, `PushOptInBanner.tsx`
  - APIs: `/api/me`, `/api/me/export`, `/api/presence`, `/api/friends`, `/api/friends/requests`, `/api/friends/requests/[id]`, `/api/friends/[id]`, `/api/friends/block`, `/api/friends/link`, `/api/invites` (incl. 1:1 `duo` rooms)
- **Scheduling, Timezones, Chat & Accountability:**
  - `apps/web/lib/schedule/recurrence.ts` (DST-safe weekly RRULE expansion, local time hints, `.ics` generator, Google Calendar URLs)
  - `apps/web/components/room/ScheduleDialog.tsx` + APIs (`/api/rooms/[roomId]/schedule`, `/api/schedule/[id]/rsvp`, `/api/schedule/[id]/ics`, `/api/cron/reminders`)
  - `apps/web/components/room/RoomChatPanel.tsx`, `SharedTodoPanel.tsx`, ephemeral avatar reactions (`useRoomPresence.ts`, `PresenceList.tsx`)
  - `apps/web/lib/streaks.ts` (Streaks 2.0 freezes + duo streak), `WeeklyGoalCard.tsx`
- **Notifications, Push & Safety:**
  - `apps/web/lib/push/sendPush.ts` (`web-push` with quiet hours & 410 cleanup), `/api/notifications`, `/api/notifications/read`, `/api/push/subscribe`
  - `apps/web/lib/safety/moderation.ts`, `/api/rooms/[roomId]/ban`, `/api/reports`, `docs/safety.md`
- **Tests:** `apps/web/tests/unit/recurrence.test.ts` (5 tests), `apps/web/tests/unit/phase-c-social.test.ts` (6 tests), expanded `apps/web/tests/integration/rls.test.ts`

### Acceptance Criteria

- ✅ `pnpm security:check && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build` all pass (`apps/collab`: 7/7, `apps/web`: 76/76 unit tests).
- ✅ DST-safe weekly recurrence across `America/New_York`, `Europe/London`, and `Asia/Kolkata`, late-night hints, and `.ics` output unit-tested.
- ✅ Streaks 2.0 freezes, duo streak, moderation validation, and quiet hours unit-tested.
- ⚠️ Live multi-account push delivery and `rls.test.ts` execution against Postgres require Supabase CLI/Docker & VAPID keys (see `HUMAN_TODO.md`).

---

## Phase D — Study Engine, SRS Upgrades, AI Quality & Analytics (Completed — 2026-12-05)

### What Shipped

- **Migrations & Types:**
  - `supabase/migrations/20261205000300_phase_d_study_engine.sql` (`rooms.require_card_approval`, `flashcards.approved` / `created_by` + member CRUD RLS, updated `get_due_cards` to require `approved = true`, `card_reviews` idempotent review history + RLS, `room_files` + `room-files` Storage bucket + RLS, `ai_usage_daily` cost-guard table [service role only], `sessions.notes_snapshot`, GIN FTS indexes + `search_study_content` RPC)
  - Regenerated `supabase/ALL_MIGRATIONS.sql` and updated `apps/web/lib/supabase/types.ts`
- **SRS & Deck Management:**
  - `apps/web/lib/srs/scheduler.ts` (pluggable `SrsScheduler` interface + `sm2Scheduler`, `isLeechCard` at >= 8 failures), `apps/web/lib/srs/csvImport.ts` (200+ row CSV/Anki TSV import parser, Jaccard near-duplicate filtering, CSV export serializer)
  - APIs: `/api/flashcards`, `/api/flashcards/[id]`, `/api/flashcards/import`, `/api/flashcards/export`, `/api/flashcards/review` (idempotent `reviewId` + `card_reviews` logging), `/api/sessions/[sessionId]/approve-cards`
  - UI: `/room/[roomId]/deck` (`RoomDeckManager.tsx`), `/report/[sessionId]` Review Before Save flow (`ReportView.tsx`), `RoomSettingsDialog.tsx` approval toggle, `/study` idempotent `reviewId`
- **AI Quality, Cost Guard, Quiz & Room Assistant:**
  - `apps/web/lib/ai/costGuard.ts` (`checkAndRecordAiUsage`, `AiQuotaError`, per-user & per-room daily caps), `apps/web/lib/ai/llm.ts` (Gemini default + optional Groq/OpenAI/Anthropic REST adapters), `apps/web/lib/ai/quizSchema.ts`
  - `apps/web/lib/ai/report.ts` (enforces AI caps, deduplicates against room deck, respects `require_card_approval`)
  - APIs & UI: `/api/sessions/[sessionId]/quiz` + `LiveQuizPanel.tsx` (synced over Supabase Realtime Broadcast), `/api/rooms/[roomId]/assistant` + `AiAssistantPanel.tsx`
- **Materials, Search & Analytics:**
  - `/api/rooms/[roomId]/files`, `/api/rooms/[roomId]/files/[fileId]`, `MaterialViewer.tsx` (Yjs-synced active file & page)
  - `/api/search` + `StudySearchBar.tsx` on `/dashboard`
  - `apps/web/lib/analytics/studyAnalytics.ts`, `/analytics` (`AnalyticsCharts.tsx`: mastery by topic, 14-day retention curve, focus-by-hour heatmap, session duration trend)
- **Tests:** `apps/web/tests/unit/phase-d-study.test.ts` (9 tests), expanded `apps/web/tests/integration/rls.test.ts`, updated `apps/web/tests/unit/report-generation.test.ts`

### Acceptance Criteria

- ✅ `pnpm security:check` (177 files), `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (`apps/collab`: 7/7, `apps/web`: 85/85 unit tests; 8 RLS skipped locally), and `pnpm build` all pass.
- ✅ 200-card CSV import & Anki TSV parsing, near-duplicate skipping, leech detection, analytics calculations, AI quota guard, and quiz schema validation unit-tested.
- ⚠️ Live Postgres FTS (`search_study_content`) and `rls.test.ts` execution remain gated on Supabase CLI/Docker (see `HUMAN_TODO.md`).

---

## Phase E — Engagement & Delight (Completed — 2026-12-05)

### What Shipped

- **Migrations & Types:**
  - `supabase/migrations/20261205000400_phase_e_engagement.sql` (`profiles.xp`, `leaderboard_opt_in`, `theme_pref`, `accent_pref`, `avatar_frame`, `locale`, `onboarding_completed`; `rooms.emoji` & `banner_color`; `user_achievements` + RLS; `get_friends_weekly_leaderboard()` RPC enforcing friends-only opt-in & blocking checks)
  - Regenerated `supabase/ALL_MIGRATIONS.sql` and updated `apps/web/lib/supabase/types.ts`
- **XP, Achievements & Friends Leaderboard:**
  - `apps/web/lib/gamification/xp.ts` (`calculateFocusXp`, `calculateReviewXp`, `levelForXp` monotonic non-decay curve)
  - `apps/web/lib/gamification/achievements.ts` (`ACHIEVEMENTS`, `evaluateAchievementIds`, `awardXpAndEvaluateAchievements` idempotent upsert)
  - Wired into `/api/rooms/[roomId]/timer` focus completions and `/api/flashcards/review`
  - `/api/leaderboard`, `AchievementsCard.tsx`, and `FriendsLeaderboardCard.tsx` on `/dashboard`
- **Ambient Sounds, Customization & Micro-Interactions:**
  - `AmbientSoundPanel.tsx` (local Web Audio synthesized Rain, White Noise, Brown Noise, Warm Pad + volume + Silent co-study mode wired into `VoicePanel.tsx` & `RoomLayout.tsx`)
  - `globals.css`, `layout.tsx`, `ThemeToggle.tsx`, `Avatar.tsx`, `ProfileSettingsForm.tsx`, `RoomSettingsDialog.tsx`, `TopBar.tsx` (dark/light/warm themes, 5 accent colors, achievement avatar frames, room emoji & banner color, `@media (prefers-reduced-motion: reduce)`)
  - `ConfettiBurst.tsx` (goal-met confetti honoring `prefers-reduced-motion`)
- **Onboarding & i18n:**
  - `OnboardingModal.tsx` (3-step tour with Skip + `/api/onboarding/sample` Demo Study Room with starter flashcards)
  - `apps/web/lib/i18n/messages.ts` & `I18nProvider.tsx` (`en` & `hi` switcher, RTL-safe logical utilities)
- **Tests:** `apps/web/tests/unit/phase-e-engagement.test.ts` (5 tests), expanded `apps/web/tests/integration/rls.test.ts`, fixed CommonJS `web-push` import warning in `lib/push/sendPush.ts`

### Acceptance Criteria

- ✅ `pnpm security:check` (186 files), `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (`apps/collab`: 7/7, `apps/web`: 90/90 unit tests; 9 RLS skipped locally), and `pnpm build` all pass with zero warnings on `sendPush.ts`.
- ✅ XP calculations, achievement evaluation, idempotent award handling, and `en`/`hi` dictionary lookups unit-tested.
- ⚠️ Live Postgres execution of `get_friends_weekly_leaderboard()` and `user_achievements` RLS remains gated on Supabase CLI/Docker (see `HUMAN_TODO.md`).

---

## Phase F — Mobile App (PWA + Capacitor Store Wrapper) (Completed — 2026-12-05)

### What Shipped

- **PWA Manifest, Icons & Service Worker:**
  - `apps/web/app/manifest.ts` (`/manifest.webmanifest`, standalone mode, shortcuts for New Room & Study Cards, PNG + maskable + SVG icons)
  - `scripts/generate-icons.mjs` generated `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, and `icon.svg` under `apps/web/public/icons/`
  - `apps/web/public/sw.js` (app-shell pre-cache, static cache, `/offline` page fallback, strict bypass of `/api/*` and `/auth/*`, Web Push `push` & `notificationclick` handlers, `SKIP_WAITING` update activation)
  - `apps/web/components/pwa/PwaManager.tsx` (`beforeinstallprompt` install UX, iOS Safari A2HS guide, `"New version available"` update prompt, Capacitor deep link listener) mounted in `Providers`
  - `apps/web/app/offline/page.tsx` offline study route fallback
- **Offline Flashcard Queue & Mobile Polish:**
  - `apps/web/lib/srs/offlineQueue.ts` (IndexedDB due-card cache + `pending_reviews` queue keyed by idempotent `reviewId`) wired into `apps/web/app/study/page.tsx` with automatic reconnect flush + `"Offline"` badge
  - `apps/web/app/layout.tsx` & `globals.css` (`viewportFit: 'cover'`, safe-area inset padding on mobile tab bar & overlays, `16px` mobile form input sizing to avoid iOS Safari auto-zoom)
  - `apps/web/lib/mobile/haptics.ts` + `CanvasWhiteboard.tsx` stylus/palm rejection & primary-pointer checks
- **Capacitor Wrapper & Documentation:**
  - `apps/web/capacitor.config.ts`, `apps/web/lib/mobile/capacitor.ts`, `mobile/android/AndroidManifest.snippet.xml`, `mobile/ios/Info.plist.snippet`
  - `docs/mobile.md` (PWA push caveats, Android APK build instructions, iOS audio/mic Info.plist setup, Play/App Store privacy labels, test matrix) & updated `HUMAN_TODO.md`
- **Tests:** `apps/web/tests/unit/phase-f-mobile.test.ts` (3 tests)

### Acceptance Criteria

- ✅ `pnpm security:check` (194+ files), `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` (`apps/collab`: 7/7, `apps/web`: 93/93 unit tests; 9 RLS skipped locally), and `pnpm build` (including `/manifest.webmanifest` & `/offline`) all pass.
- ✅ Manifest shortcuts/maskable icons, offline review queue filtering, and universal/custom-scheme `/r/<slug>` deep link parsing unit-tested.
- ⚠️ Physical Android APK compilation (Android Studio SDK), iOS Xcode signing, and live mobile Web Push verification require human developer hardware/accounts (see `HUMAN_TODO.md`).

---

## Phase G — Hardening, Scale & Operations (Completed — 2026-12-05)

### What Shipped

- **Collab Compaction & Cold-Start Resilience:**
  - `apps/collab/src/persistence.ts` & `index.ts`: Yjs snapshot compaction (`compactYjsState`) + 512 KB warn / 2 MB critical threshold logging (`checkDocumentSize`)
  - `apps/web/lib/retry.ts` (`computeBackoffDelay` with jitter + `collabHttpHealthUrl`) wired into `apps/web/lib/yjs/useYDoc.ts` and `Whiteboard.tsx` (`next/dynamic` lazy loading for `tldraw` + `"Waking up the room workspace…"` progress UX)
- **Observability, Performance & Supply Chain:**
  - `apps/web/lib/logger.ts` (`scrubPii`, `logInfo`, `logWarn`, `logError`), `apps/web/lib/telemetry/errorReporter.ts` (optional `SENTRY_DSN`/`NEXT_PUBLIC_SENTRY_DSN` with PII scrubbing & graceful no-op)
  - `apps/web/app/api/health/route.ts` (`/api/health`)
  - `supabase/migrations/20261205000500_phase_g_indexes.sql` (hot-query composite indexes on `activity_events`, `focus_logs`, `flashcards`) + regenerated `supabase/ALL_MIGRATIONS.sql`
  - `.nvmrc` (`22`), `.github/dependabot.yml`, `pnpm audit` step in `.github/workflows/ci.yml`
- **Documentation & Tooling:**
  - `README.md`, `docs/architecture.md` (with Mermaid diagram), `docs/api.md`, `docs/data-model.md`, `docs/runbook.md` (deploy, rollback, `pg_dump`/`pg_restore` backups, key rotation, `$0` free-tier ceilings), `CONTRIBUTING.md`
  - `scripts/load-sanity.mjs` (concurrent `/api/health` + collab `/health` sanity harness)
  - Updated `AUDIT.md` (Final Hardening Resolution) & `DECISIONS.md` (ADR-013)
- **Tests:** `apps/collab/src/persistence.test.ts` (now 9 tests), `apps/web/tests/unit/phase-g-hardening.test.ts` (3 tests)

### Final Verification Summary

- ✅ `pnpm security:check` passed (203 files scanned).
- ✅ `pnpm typecheck`, `pnpm lint`, and `pnpm format:check` all exited 0.
- ✅ `pnpm test`: `apps/collab` 9/9 passed; `apps/web` 96/96 unit tests passed across 17 files (9 RLS integration tests in `tests/integration/rls.test.ts` skipped locally due to no Docker/Supabase CLI).
- ✅ `pnpm build` exited 0 (`apps/collab` `tsc` + `apps/web` `next build`, including `/api/health`, `/manifest.webmanifest`, `/offline`).
- ⚠️ `pnpm audit --prod --audit-level=high` reported upstream advisories in `next@15.5.27`, `postcss@8.4.31`, `ws@8.22.0`, and `zod@3.25.76`; Dependabot `.github/dependabot.yml` added for automated lockfile PRs.
- ⚠️ Live staging `scripts/load-sanity.mjs` execution, Supabase CLI RLS run, and physical Android/iOS device testing remain tracked honestly in `HUMAN_TODO.md`.
