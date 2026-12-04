# STUDY ROOM OS — MASTER PROMPT

> **Give this entire file to the coding agent as its primary instruction.**
> Put it in the repo root next to `STUDY_ROOM_OS_SPEC.md`. This file _extends and overrides_ the spec where they conflict (the code now uses Gemini + Groq, not OpenAI + Anthropic, and the vision has grown beyond v1).

---

## 0. READ THIS FIRST — OPERATING RULES

You are the lead engineer finishing **Study Room OS** and growing it from a web MVP into a full product (web + installable PWA + mobile app) for **people who study together across distance**.

**Rules of engagement (non-negotiable):**

1. **Audit before you build.** Phase A is an honest audit. `AUDIT.md` in the repo is **stale** (it says several files are missing that now exist). Do not trust it, and do not trust this prompt's "Known State" blindly either — **verify every claim against the code** and write a fresh `AUDIT.md`.
2. **Work in phases, in order.** After each phase: `pnpm typecheck && pnpm lint && pnpm test`, run the app, verify the acceptance criteria, fix, then **commit** (one commit per logical unit, conventional-commit messages). Never start the next phase with a red build.
3. **Never fake completion.** If something can't be verified (needs a real API key, a second browser, a phone), say so explicitly in `PROGRESS.md` instead of claiming it works. Mocks are allowed only when clearly labelled and behind an env flag.
4. **Security is a feature.** RLS on every table. Service-role key server-only. Validate every input with Zod. Never log secrets, tokens, audio, or transcript text.
5. **Migrations are additive and forward-only.** Never edit `0001`–`0003` or the existing timestamped migrations. Add new ones (`supabase/migrations/<timestamp>_<name>.sql`) and regenerate `supabase/ALL_MIGRATIONS.sql` at the end of each phase so a human can paste it into the SQL editor.
6. **$0 budget by default.** The project targets free tiers (Vercel Hobby, Render Free, Supabase Free, LiveKit Cloud Free, Groq Free, Gemini Free). Every feature you add must work within free-tier limits or degrade gracefully. **Check current free-tier limits in the vendors' docs before relying on any number**; do not assume.
7. **When you need something only the human can provide** (API keys, accounts, store listings, domain, phone testing), **stop that thread**, add it to `HUMAN_TODO.md` with exact click-by-click steps, and continue with everything that doesn't depend on it.
8. **Keep three living files up to date:**
   - `PROGRESS.md` — what's done / in progress / blocked, per phase, with dates.
   - `DECISIONS.md` — every non-obvious technical decision with the reason and rejected alternatives (ADR-style, short).
   - `HUMAN_TODO.md` — things the human must do, ordered, with exact steps.
9. **Boring beats clever.** Prefer well-documented libraries and patterns. Don't add a dependency you can replace with 20 lines of code. Justify each new dependency in `DECISIONS.md`.
10. **Honest product copy.** README, landing page, and in-app text must describe what the product actually does today — including limitations (e.g., focus-mode mute is client-enforced). No inflated claims.
11. **Ask at most one batched round of questions per phase**, only for decisions that are genuinely blocking and irreversible. Otherwise pick the sensible default, record it in `DECISIONS.md`, and move on.

---

## 1. PRODUCT VISION

**Tagline:** _Study with friends, even when you're not in the same city._

Study Room OS is a **virtual study room** — and the long-term goal is a complete **social study platform** for friends, classmates, and long-distance study partners:

- A **private, always-there room** for your people: shared whiteboard, notes, synced Pomodoro, voice, focus mode.
- **Friends** you can see online, invite to a session in one tap, and keep accountable.
- **Scheduling that respects time zones**, because "long-distance" often means different zones.
- An **AI layer** (consent-first) that turns a session into a report and flashcards, and a **spaced-repetition** engine that makes the group's work stick.
- **Streaks, goals, and gentle accountability** so studying together becomes a habit.
- A real **installable mobile experience** (PWA first, then store-ready wrapper).

### Target users

1. **Long-distance friend/partner pairs** (2–4 people, recurring sessions) — _primary persona_
2. **College study groups** (4–10 people) and exam-prep cohorts
3. **Solo studiers** who want "body-doubling" (studying alongside others silently)

### Product principles

- **Low friction:** a friend can join from a link in under 10 seconds, as a guest if needed.
- **Calm, not noisy:** this is a focus tool. No dark patterns, no spammy notifications, no engagement bait.
- **Privacy by default:** transcription is opt-in, per-session, consented by every participant; audio is never stored.
- **Works on bad networks:** long-distance friends may be on weak connections. Degrade gracefully (voice-only, offline edits via Yjs, reconnect states).
- **Works on a phone:** every screen is usable at 360px width.

### Explicit non-goals (unless the human says otherwise later)

Payments/monetization, institutional/admin dashboards, video calling as a core feature (screen-share and optional camera are allowed later as stretch), public social feed.

---

## 2. CURRENT STATE (starting point — VERIFY EACH ITEM)

### 2.1 Repository

pnpm monorepo: `apps/web` (Next.js 15, React 19, TS strict, Tailwind v4), `apps/collab` (Hocuspocus WebSocket server with Supabase persistence), `supabase/` (migrations, config, seed). Node ≥ 22. Deployment target: Vercel (web) + Render free (collab) + Supabase + LiveKit Cloud + Groq (Whisper) + Gemini.

### 2.2 What appears to be implemented

- Auth: magic link / guest (anonymous) flow, `/login`, `/auth/callback`, middleware session refresh.
- Rooms: create (`/api/rooms`), join gate `/r/[slug]` via `join_room` RPC, `resolve_room_slug` RPC, 16-char slugs, dashboard with room list + `UserHeatmap`.
- Collab: Hocuspocus server with Supabase-token auth + `room_members` check; Tiptap notes (`NotesEditor`), tldraw whiteboard via Yjs (`useYjsStore`).
- Timer: server-authoritative state machine (`lib/timer/compute.ts`, `useServerClock`, `useRoomTimer`, `/api/rooms/[roomId]/timer`) with unit tests.
- Voice: LiveKit token route + `VoicePanel` with focus-mode muting.
- AI plumbing: `/api/sessions/[id]/transcribe` (Groq Whisper), `/api/sessions/[id]/report/generate` (Gemini), `ConsentDialog`, `SessionReportModal`.
- SRS: `sm2.ts`, `/study` page, `/api/flashcards/review`.
- Streaks: `lib/streaks.ts`. Activity feed + room stats components.
- Tests: unit (timer, sm2, streaks, rooms, join-room, report parsing/generation, transcribe), one RLS integration test, one Playwright spec.

### 2.3 Suspected defects & gaps spotted in a first read (confirm, then fix in Phase A)

| #   | Finding                                                                                                                                                                                                                                                           | Why it matters                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Report status mismatch.** DB/types use `'ready'`, but `report/generate` writes `'completed'` (via an `as unknown as ReportStatus` cast) and `SessionReportModal` checks `'completed'`. The DB `check` constraint only allows `pending/processing/ready/failed`. | The update will be **rejected by Postgres**, so reports can never reach "done".                                                                                     |
| 2   | **Report prompt omits the transcript.** `generate` builds its prompt from only `notesText` + `boardLabels`; `transcript_segments` are never read.                                                                                                                 | The AI layer ignores its main input. Reports/flashcards will be thin or hallucinated.                                                                               |
| 3   | **Report generation is triggered by a self-`fetch` from `/end`, not awaited**, authenticated with `Bearer <service role key>` sent over HTTP to its own public URL.                                                                                               | On Vercel, the function may be frozen after the response is returned; the job can silently die. Sending the service key over a self-call is also an avoidable risk. |
| 4   | **Reports only created if `transcription_on`.**                                                                                                                                                                                                                   | Sessions without transcription still have notes/board; the spec wants a report from all inputs. Decide and document.                                                |
| 5   | **`session_reports` row is inserted with `status:'pending'`, never `'processing'`;** no idempotency (a second end/retry would violate the primary key).                                                                                                           | Race conditions and stuck states.                                                                                                                                   |
| 6   | **No UI to start/end a session** wired into `RoomLayout` (no `SessionControls`, no `TopBar`, no invite-link copy, no owner room-settings for `transcription_allowed`). `ConsentDialog` is only referenced from `VoicePanel`.                                      | Core AI flow may be unreachable from the UI. Verify.                                                                                                                |
| 7   | **Missing pages:** `/report/[sessionId]`, `/room/[roomId]/replay/[sessionId]`. Missing: split view, command palette, footer connection strip, resizable panels, mobile layout.                                                                                    | Spec features not delivered.                                                                                                                                        |
| 8   | **`RoomLayout` is a fixed 320px sidebar** — not responsive.                                                                                                                                                                                                       | Unusable on phones.                                                                                                                                                 |
| 9   | **`env.server.ts` hard-requires `GROQ_API_KEY` and `GEMINI_API_KEY`** at import time (comment says optional).                                                                                                                                                     | App won't boot without all AI keys; contradicts "features degrade gracefully". Spec still lists Anthropic/OpenAI in places — code and docs have diverged.           |
| 10  | **In-memory rate limiter** (`lib/rateLimit.ts`) — per-instance only.                                                                                                                                                                                              | Ineffective on serverless/multi-instance. Needs a shared store (e.g. Upstash Redis free tier) or Postgres-based limiter.                                            |
| 11  | **`dashboard` shows room name + role only** (no member count, last session, streak card, "join with code" input).                                                                                                                                                 | Spec 8.7 incomplete.                                                                                                                                                |
| 12  | **Heatmap/streak semantics** — AUDIT noted the heatmap was in the sidebar; confirm it is per-user on the dashboard and the streak card exists.                                                                                                                    | Spec 8.7.                                                                                                                                                           |
| 13  | **`Whiteboard.tsx` has `any` casts and no fallback** if the tldraw–Yjs binding misbehaves; `board_edited`/`note_edited` events not emitted.                                                                                                                       | Fragile; replay depends on these events.                                                                                                                            |
| 14  | **Tab layers in `RoomLayout`** mount/unmount editors on tab switch (`activeTab === 'notes' &&`), which tears down the Yjs provider each switch.                                                                                                                   | Wasted reconnects, cursor flicker, lost undo history.                                                                                                               |
| 15  | **`DEPLOY.md` and `.env.example` diverge from the spec** (e.g., `ANTHROPIC_API_KEY` optional but unused; spec says OpenAI).                                                                                                                                       | Confusion for future contributors.                                                                                                                                  |
| 16  | **Collab server on Render Free sleeps after ~15 min idle** (~50 s cold start).                                                                                                                                                                                    | Bad first impression for "join in 10 seconds." Needs a keep-alive strategy or better host (see Phase G).                                                            |
| 17  | Possible **RLS gaps** introduced by later features (`activity_events` insert policy, `focus_logs`, `room_documents`).                                                                                                                                             | Re-verify with real tests, not by reading.                                                                                                                          |

> If any of these turn out to be wrong, say so in the new `AUDIT.md` and move on. If you find _additional_ defects, add them to the table.

---

## 3. GLOBAL ENGINEERING STANDARDS

### 3.1 Code

- TypeScript `strict`; no `any` without an `// eslint-disable-next-line` and a reason; no `as unknown as` casts to silence the type system (fix the type or the data instead).
- Zod for all external input (API bodies, query params, env, LLM output, webhooks).
- API errors: JSON `{ error: string }` with correct status (400/401/403/404/409/413/429/500). Never leak stack traces or provider error bodies to the client.
- Server components for data fetching where possible; client components only for interactivity.
- One source of truth for shared types/schemas: introduce `packages/shared` (zod schemas + inferred types) when ≥3 places share a shape. Generate Supabase types with `supabase gen types typescript` and commit them.
- Feature flags via env (`NEXT_PUBLIC_FEATURE_*`) for risky/large features so partial work can ship dark.

### 3.2 Security & privacy

- RLS enabled on **every** new table, with tests proving non-members/non-friends can't read or write.
- Service-role usage only in server code; add a CI grep that fails the build if `SUPABASE_SERVICE_ROLE_KEY` or `admin.ts` is imported from a `'use client'` file.
- Invite slugs are secrets: ≥16 chars, rotatable by the owner (Phase B).
- **Abuse controls:** rate limits on auth-adjacent and AI routes, per-user + per-IP; max payload sizes; owner can remove members; users can block/report.
- **Transcription:** explicit per-session consent from _each_ participant; red "Transcribing" badge always visible; declined users send **zero** audio (verify in the network tab and with a test); audio never persisted; transcripts deletable by the room owner and auto-purged after N days (configurable, default 30).
- **Data rights:** "Export my data" (JSON) and "Delete my account" (cascade) in settings.
- Add a `SECURITY.md` describing the threat model and how to report vulnerabilities.
- Content-Security-Policy headers in `next.config.ts` (allow Supabase, LiveKit, collab WS, Groq/Gemini are server-only).

### 3.3 Quality gates (CI — GitHub Actions)

- On every PR/push: install (pnpm, frozen lockfile) → typecheck → lint → unit tests → build. Nightly or on-label: RLS integration tests (Supabase CLI in CI) + Playwright smoke.
- Add `pnpm format:check` to CI.
- Add Lighthouse CI (performance ≥ 80, accessibility ≥ 95, PWA installable) on the landing page and dashboard.
- Coverage isn't a vanity target, but **all pure logic** (timer, sm2, streaks, scheduling/timezone math, XP, report parsing) must be unit-tested.

### 3.4 Accessibility & UX

- Keyboard reachable everywhere; visible focus; `aria-live="polite"` for timer phases and toasts; respect `prefers-reduced-motion`; color contrast ≥ WCAG AA; no information conveyed by color alone (speaking, status, errors).
- Every async surface has **loading, empty, error, and offline** states.
- Responsive from 360px up; touch targets ≥ 44px on mobile.

### 3.5 Design system

Follow spec §10 (dark-first, indigo `#6366f1` + cyan `#22d3ee`, Inter + JetBrains Mono, engineered grid look, small uppercase mono labels) **plus**: a light theme, a calm "warm" theme option, and consistent tokens in `globals.css`. Build reusable primitives in `components/ui` (Button, Input, Dialog, Sheet/Drawer for mobile, Tabs, Toast, Skeleton, EmptyState, Avatar, Badge, Tooltip, DropdownMenu, Select).

---

## 4. ROADMAP (execute in order)

Each phase has: **Goal → Tasks → Acceptance criteria**. Do not skip acceptance criteria. Tick them off in `PROGRESS.md`.

---

### PHASE A — Audit, stabilize, make the build trustworthy

**Goal:** a green, honest baseline.

**Tasks**

1. Install, typecheck, lint, test, build. Record the baseline results (including failures) in `AUDIT.md`.
2. Rewrite `AUDIT.md` from scratch: a table of _every_ spec section (§8.1–8.8, §6, §12, §13) and every item in §2.3 above → **Done / Partial / Missing / Broken**, with file paths and evidence.
3. Fix the **report pipeline** (#1–#5):
   - Single status vocabulary: `pending → processing → ready | failed`. Update `generate`, types, modal, and any consumers. Remove the `as unknown as` casts.
   - Build the LLM context from: ordered `transcript_segments` (with speaker display names and offsets), notes plain text, whiteboard labels. Truncate/map-reduce when over a token budget (see Phase D for provider-aware limits). Include speaker names; never include user emails.
   - Make generation **idempotent and durable**: `UPDATE session_reports SET status='processing' WHERE session_id=$1 AND status IN ('pending','failed') RETURNING *` as a lock; return 409 if already processing/ready.
   - Replace the self-`fetch` + service-key-over-HTTP pattern. Preferred: have `/end` **await** a shared function `generateReport(sessionId, inputs)` (it has `maxDuration = 60`), and expose a retry endpoint `POST /api/sessions/:id/report` for members to re-run a failed report. If runtime limits make awaiting unsafe, use a durable queue (Postgres-backed job table processed by a Vercel cron or Supabase Edge Function) — record the choice in `DECISIONS.md`.
   - Decide: **generate a report for every ended session that has any input** (transcript, notes, or board text); with no input, create a `ready` report with a friendly "nothing to summarize" state instead of calling the LLM.
   - Create `lib/ai/llm.ts` — a provider-agnostic wrapper (`generateJson<T>({system, user, schema})`) with: Gemini default, strict JSON mode, Zod validation, **one** repair retry with the validation error, fence stripping, timeout, and clear typed errors. Keep `@anthropic-ai/sdk` and `openai` out of `package.json` unless actually used (remove dead dependencies).
4. Fix env handling: `env.server.ts` must make AI/LiveKit keys **optional**; routes that need them return `503 { error: 'Feature not configured' }`; UI hides/disables the feature with an explanation. `.env.example`, `DEPLOY.md`, README, and the spec's env section must all agree.
5. Fix `RoomLayout` tab teardown (#14): keep both editors mounted, toggle visibility with CSS (`hidden`/`aria-hidden`), or lift providers above the tabs.
6. Remove `any` in `Whiteboard.tsx`; add the **canvas fallback whiteboard** behind `NEXT_PUBLIC_WHITEBOARD=fallback` (spec §8.2) and a runtime error boundary that offers to switch.
7. Replace the in-memory rate limiter with an interface (`RateLimiter`) and two implementations: in-memory (dev/single instance) and **Upstash Redis REST** (production, free tier) selected by env. Keep tests.
8. Expand RLS integration tests to cover **every** table (see §3.2). Run against a local Supabase via CLI.
9. Add CI (GitHub Actions) per §3.3. Add Playwright config that can run against local dev with the two-browser smoke test.
10. Add `SECURITY.md`, CSP headers, and the "no service key in client" CI check.

**Acceptance**

- Fresh clone → `pnpm install && pnpm typecheck && pnpm lint && pnpm test && pnpm build` all pass.
- A session with a seeded transcript produces a `ready` report whose flashcards are inserted and whose summary demonstrably reflects the transcript (add a unit/integration test with a mocked LLM and a fixture).
- Failing LLM → `failed` status with a user-safe message and a working retry.
- With no AI keys set, the app boots and the AI UI is cleanly disabled.
- RLS tests green for all tables.

---

### PHASE B — Finish the v1 spec (the room becomes a complete product)

**Goal:** every item in `STUDY_ROOM_OS_SPEC.md` §8 and §9 works end-to-end.

**Tasks**

1. **Room shell** per spec §9: `TopBar` (room name, copy-invite button with toast, `PresenceStack` with speaking rings, session controls), left rail (timer, focus toggle, session stats), center (tabs: Whiteboard | Notes | **Split view**), right sidebar (voice, activity, members). Use `react-resizable-panels`; persist layout in `localStorage`. Footer **status strip**: Collab / Voice / Realtime connection badges + session clock.
2. **Mobile layout:** timer pinned on top, bottom tab bar (Board / Notes / Voice / Activity / Members), drawers for secondary panels. Test at 360×640.
3. **Session lifecycle UI:** `SessionControls` — Start session (with "Enable transcription" toggle only if `rooms.transcription_allowed`), End session (confirm dialog), active-session indicator. `ConsentDialog` shown to **every member** when a transcription session starts or when they join mid-session; red "Transcribing" badge; "Stop my transcription" button. Break-only capture per spec §8.5 using `MediaRecorder` in 30 s chunks, with Safari/iOS `audio/mp4` fallback.
4. **Room settings (owner):** rename, focus/break durations, focus-mode toggle, `transcription_allowed`, **rotate invite link**, remove member, delete room. New migration for slug rotation (RPC `rotate_room_slug(room_id)`, owner-only).
5. **Report page** `/report/[sessionId]`: realtime status ("Generating…" → ready/failed + retry), summary card, key-concept list/graph (`ConceptGraph` — simple force or radial layout from `related`), action items (checkable, saved per user), flashcard list with "Study these now".
6. **Study page polish:** per-room and "all rooms" filters, session summary at end ("12 cards, 83% good+"), undo last rating, keyboard shortcuts, empty state. Make sure `get_due_cards` is the single source for due logic.
7. **Dashboard completion (spec 8.7):** room cards (members count, last session time, live "N studying now" badge), Create dialog (via API, not direct DB insert), **Join with code/link** input, streak card (current/longest), 26-week heatmap, "Due flashcards" quick link. Per-room stats in the sidebar (total focus hours, sessions count, top contributors).
8. **Activity events:** emit `joined/left` (client), `note_edited/board_edited` (debounced ≤1/min/user), timer + session events (server).
9. **Replay** `/room/[roomId]/replay/[sessionId]`: scrubber over event timeline + synced transcript list; click an event to seek. (Stretch: periodic Yjs snapshots table `doc_snapshots` to reconstruct notes/board at time _t_, with retention policy.)
10. **Command palette** (`cmdk`, Ctrl/Cmd+K): timer actions, switch tabs, copy invite, start/end session, go to dashboard/study.
11. **Landing page** (`/`): honest hero, how-it-works, features, privacy section (explain consent + ephemeral audio), FAQ, "Create a room" CTA, demo placeholder. Add `metadata`, OG image, `robots`, `sitemap`.
12. **Error/empty/loading** states everywhere; 404 and error pages; toasts via `sonner`.
13. **Tests:** Playwright two-context smoke (timer sync <1 s, notes sync, end session → report page), plus unit tests for any new pure logic.

**Acceptance**

- Spec §16 Definition of Done is met (see end of this file for the project-wide DoD).
- Two real browsers (and one phone-sized viewport) complete: create room → join via link as guest → timer sync → notes/board sync → voice connects → focus-mode mute → start session with consent → end → report + flashcards → study them.
- Declining transcription provably sends **zero** audio.

---

### PHASE C — The long-distance social layer (the heart of the vision)

**Goal:** make this a place you return to with _your people_, not just a utility you open once.

#### C.1 Identity & profiles

- Profile page/settings: display name, avatar (Supabase Storage bucket with RLS + size/type limits; generated initials/gradient fallback), color, **time zone** (auto-detected, editable), optional bio, "what I'm studying" tags, pronouns (optional).
- Unique, URL-safe **handle** (`@sara`) with case-insensitive uniqueness constraint; used for friend search and invites.
- Upgrade path for guests: "Save your progress" converts an anonymous user to an email/Google account (Supabase `updateUser` / link identity) without losing rooms, cards, streaks.

#### C.2 Friends

- Tables: `friendships (id, requester_id, addressee_id, status: pending|accepted|blocked, created_at, responded_at)` with a unique pair constraint (order-independent via `least/greatest` unique index) and RLS (only the two parties can see/modify).
- Features: search by handle, send/accept/decline/cancel request, remove friend, **block** (blocks hide profiles, prevent invites, and remove from shared rooms' invite eligibility). Also friend-by-link (`/f/<token>`) for sharing outside the app.
- **Friends list** with presence ("studying in _Room X_", "online", "last seen 3h ago" — respect a "show my activity" privacy toggle).
- Presence design: keep room presence on Supabase Realtime Presence (already built). For global "friends online", **don't** open a per-friend channel; use a lightweight `user_presence` table (`user_id, status, room_id, updated_at`) updated by a heartbeat (every ~60 s while the tab is visible, plus `visibilitychange`/`pagehide`) and read via a single RLS-guarded query + Realtime on that table filtered to friends. Document the cost/limits in `DECISIONS.md`.

#### C.3 One-tap invites ("come study with me")

- From the friends list or a room: **Invite** → creates a notification for the friend and (if they have push enabled) a push message. Deep link opens `/r/[slug]` (join gate) directly.
- "Study buddy room": auto-created **private 1:1 room** the first time two friends want to study together (`rooms.kind = 'duo'`), reusable thereafter.
- Room visibility enum: `private` (invite-only, default), `friends` (any accepted friend of the owner can join), `link` (anyone with the link). Enforce in `join_room` RPC, not just UI.

#### C.4 Scheduling that respects time zones

- Tables: `scheduled_sessions (id, room_id, created_by, title, starts_at timestamptz, duration_minutes, recurrence_rule text null, timezone text, created_at)` and `scheduled_session_rsvps (scheduled_id, user_id, status: going|maybe|declined)`.
- UI: create from the room ("Schedule a session"), calendar/agenda view on the dashboard, each participant sees **their own local time** plus the creator's. Show "It's 11:40 PM for Aditi" hints to avoid unreasonable times.
- Recurrence: support weekly recurrence (RRULE subset) computed in a pure, **heavily unit-tested** module (DST edge cases, month ends, users in `Asia/Kolkata` vs `America/New_York` vs `Europe/London`). Use `Intl`/`Temporal`-style logic; prefer a small, well-maintained library (justify it).
- Reminders: in-app notification + push at T-15 min and T-0; **.ics export** and "Add to Google Calendar" link. Reminder dispatch via Supabase scheduled function (pg_cron) or Vercel Cron (free tier: respect its limits; document).
- "Late/no-show" is **not** punitive: just a gentle nudge to the group.

#### C.5 Lightweight in-room communication

- **Room chat** (`room_messages`, realtime, RLS member-only, 2000-char limit, rate limited, soft delete by author/owner). Text chat stays available during focus blocks (silent), keeping voice muted but people connected.
- **Quick reactions** (👍 🔥 ☕ 💪) shown transiently on the presence avatar, broadcast over Realtime (ephemeral, not stored).
- **Nudges:** "Time to start?" / "Take a break?" one-tap messages to the room.
- **Shared to-do list per session** ("Today we'll do…"), Yjs-backed `Y.Array`, checkable by anyone; unfinished items carry over to the next session as suggestions.

#### C.6 Accountability

- **Study goals:** personal weekly focus-hours goal (e.g., 10 h) and optional **shared goal** for a room/duo. Progress rings on the dashboard and in the room.
- **Streaks 2.0:** keep the existing 10-min threshold; add optional **streak freeze** (earned, max 2 banked) and a **shared duo streak** (both studied that day, or studied together).
- **Weekly recap** (in-app, optional email later): focus hours, sessions together, cards reviewed, best day. Generated server-side from SQL (no LLM needed).
- **Gentle accountability, no shaming:** never show "X failed their goal." Show encouragement and invite-to-study actions instead.

#### C.7 Notifications (foundation used by everything above)

- `notifications (id, user_id, type, payload jsonb, read_at, created_at)` with RLS (own rows only) + Realtime; notification bell + inbox UI; per-type preferences (`notification_prefs`).
- Web Push: VAPID keys, `push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at)`, a server `sendPush` helper (`web-push`), automatic cleanup of expired (410) subscriptions. Opt-in prompt is **contextual** (after the user creates/joins a room), never on first load.
- Quiet hours (respect the user's time zone) and a per-room mute.

#### C.8 Trust & safety (required before any "friends"/"link" visibility ships)

- Report user/message (`reports` table; owner/admin visible), block, remove-from-room, ban-from-room (stored; enforced in `join_room`).
- Basic profanity/abuse guard on handles and room names (denylist + length limits).
- Rate limits on friend requests, invites, chat, and room creation.
- Moderation docs in `SECURITY.md`/`docs/safety.md`.

**Acceptance (Phase C)**

- Two accounts in different time zones: add each other as friends → one sees the other "online" → one-tap invite arrives (in-app + push where supported) → join the duo room.
- A recurring weekly session is scheduled; each user sees correct local times across a DST change (unit-tested); reminders fire; `.ics` imports into a calendar app.
- Chat works during focus blocks; reactions appear and fade; shared to-do syncs and carries over.
- Blocking a user prevents invites/joins and hides presence in both directions (RLS-tested).
- Guest → account upgrade preserves data.

---

### PHASE D — Study engine & AI depth

**Goal:** make the learning loop (discuss → capture → review → master) genuinely strong, while staying free-tier-friendly and privacy-respecting.

1. **Decks beyond AI:** manual flashcard creation/editing/deleting inside a room; tag by subject/topic; **deck view** per room; bulk import from CSV (front,back,topic) and from Anki-style TSV; export to CSV.
2. **Card quality:** after generation, show a **review-before-save** screen so the group can edit/delete/approve AI cards (default-on for the owner, configurable). Deduplicate against existing cards (normalized text + optional embedding similarity if a free embedding path exists; otherwise fuzzy match).
3. **SRS upgrades:** keep SM-2 as the default; structure `lib/srs/` so an alternative scheduler (e.g., FSRS) can be added behind an interface without a schema rewrite. Add daily new-card limits, "leech" detection (cards failed ≥ 8 times → suggest rewrite), and review history table (`card_reviews`) for analytics.
4. **Quiz mode:** generate a short quiz from a session's report (MCQ + short answer) with Zod-validated JSON; a **live group quiz** mode (host starts, everyone answers within the room, scores via Realtime) — great for long-distance friends.
5. **Study material sharing:** upload PDFs/images to a room (Supabase Storage, RLS by membership, size/type caps, virus-scan note) and a **shared PDF viewer** with synced page + pointer (Yjs awareness) and per-user highlights. Evaluate `pdfjs-dist`; record the choice.
6. **AI assistant (opt-in, in-room):** "Explain this", "Quiz me on these notes", "Turn this note into flashcards". Strict rules: use only room content as context; show sources (note excerpt) used; rate-limited; clearly labelled as AI; never sends transcript unless transcription consent exists.
7. **Provider flexibility:** the `llm.ts` wrapper supports Gemini (default), plus optional Groq-hosted LLM and Anthropic/OpenAI **only if** keys are present. Token/char budgeting per provider, map-reduce for long transcripts, and cost guard (daily per-room/per-user caps stored in DB).
8. **Analytics (personal, private):** subject breakdown, retention curve (from `card_reviews`), best study hours, session length trends. Charts via a light library (justify).
9. **Search:** Postgres full-text search across the user's notes text/report summaries/flashcards (`tsvector` + GIN, RLS-aware). Persist plain-text snapshots of notes at session end for searchability.

**Acceptance (Phase D)**

- Importing a 200-row CSV creates cards; duplicates are skipped and reported.
- AI cards go through review-before-save; a rejected card never appears in study.
- A live quiz with 2 browsers scores correctly and ends with a leaderboard.
- Uploaded PDF is only visible to room members (RLS test) and the shared viewer syncs page changes.
- Cost guards trip correctly in tests (mocked LLM).

---

### PHASE E — Engagement & delight (calm, ethical)

**Goal:** make it enjoyable to come back, without manipulation.

1. **XP & levels** (pure function, unit-tested): XP from focus minutes, sessions with friends (small bonus), cards reviewed, goals met. Show on profile; **no pay-to-win, no loss aversion mechanics.**
2. **Achievements/badges** (`achievements`, `user_achievements`): e.g., "First session", "7-day streak", "Studied with 3 friends", "100 cards mastered." Defined in code, awarded by idempotent server checks.
3. **Friends-only leaderboards** (weekly focus hours) — opt-in, hide-able; never a global public board.
4. **Ambient sounds & focus aids:** lo-fi/rain/white noise (self-hosted or properly licensed audio only — note licensing in `DECISIONS.md`), per-user volume, plays locally (not shared). Optional "silent co-study" mode with muted voice + subtle presence.
5. **Customization:** themes (dark/light/warm), accent colors, avatar frames unlocked by achievements, room banner/emoji.
6. **Micro-interactions:** phase-change chime (mutable), subtle confetti on goal completion (respect reduced motion), animated streak flame.
7. **Onboarding:** a 3-step first-run flow (name/timezone → create or join a room → try the timer) with skip, and a sample room with demo content.
8. **i18n:** wire `next-intl` (or equivalent) with `en` and `hi` as a start; no hardcoded user-facing strings in new code; RTL-safe layout.

**Acceptance (Phase E):** XP/achievement logic unit-tested and idempotent; leaderboards respect privacy toggles (RLS-tested); reduced-motion honored; language switch works for all new screens.

---

### PHASE F — Mobile app

**Goal:** a real installable app, built the pragmatic way: **PWA first, store wrapper second.**

**F.1 PWA (must-have)**

- Web app manifest (name, icons incl. maskable, theme/background colors, `display: standalone`, shortcuts: "New room", "Study cards"), service worker (Workbox or Next-compatible approach; justify choice) with: app-shell caching, offline fallback page, cached static assets, **no caching of API/auth responses**, update prompt ("New version available — reload").
- Install prompt UX (`beforeinstallprompt`) + iOS "Add to Home Screen" instructions.
- Web Push working on installed PWAs (note platform requirements and limitations in `docs/mobile.md`; verify on real devices).
- Offline: `/study` works offline for already-synced due cards, queueing reviews in IndexedDB and syncing on reconnect (idempotent review endpoint using a client-generated review id).
- Mobile polish: safe-area insets, 100dvh layouts, no accidental zoom on inputs, haptics via `navigator.vibrate` where available, pointer-event tuned whiteboard (palm rejection / stylus), bottom-sheet patterns.

**F.2 Store-ready wrapper (after PWA is solid)**

- Wrap the production web app with **Capacitor** (Android first, iOS second) unless `DECISIONS.md` justifies a different route (e.g., Expo/React Native) — record the trade-off: Capacitor reuses 100% of the web code; React Native would need rewrites of the editor, whiteboard, and LiveKit UI.
- Native bits: push (FCM/APNs) via Capacitor plugin, deep links/universal links for `/r/<slug>`, **background audio / audio-session handling** for voice, mic permissions strings, splash/icon generation, status-bar theming.
- Build pipeline docs: signing, Play Console / App Store Connect steps, privacy labels (mic usage, optional transcription), account-deletion requirement. Put the human-only steps in `HUMAN_TODO.md` (developer accounts, certificates, store listings — these cost money/time and the human decides).
- Test matrix: Android (mid-range device), iOS Safari + installed PWA, desktop Chrome/Firefox/Safari/Edge. Record known limitations honestly.

**Acceptance (Phase F)**

- Lighthouse PWA checks pass; the app installs on Android Chrome and iOS (Add to Home Screen); offline study works; push arrives on an installed PWA.
- A debug APK builds from the repo with documented commands and opens a room, hears voice, and handles a `/r/<slug>` deep link.

---

### PHASE G — Hardening, scale & operations

1. **Collab server hosting:** Render Free sleeps. Evaluate (and document in `DECISIONS.md`): keep-alive pings (note ToS/limits), a free-tier host without sleep, or a small paid plan, and **client-side UX** for cold starts ("Waking up the room…" with progress, auto-retry with backoff). Add Yjs **snapshot compaction** and size alerts for `room_documents`.
2. **Observability:** structured logging (no PII/transcripts), error tracking (Sentry free tier or equivalent, with PII scrubbing), uptime checks for `/health` and the web app, basic product metrics (privacy-respecting; no third-party trackers by default).
3. **Performance:** bundle analysis, dynamic imports for tldraw/Tiptap/PDF viewer, image optimization, database indexes reviewed with `EXPLAIN` on hot queries (activity feed, due cards, heatmap), pagination everywhere lists can grow.
4. **Resilience:** reconnect strategies for Realtime/collab/LiveKit with exponential backoff + jitter; idempotency keys on mutating endpoints; graceful handling of Supabase free-tier pausing (document the inactivity behavior and add a scheduled keep-alive if appropriate).
5. **Backups & recovery:** documented export/restore procedure for Supabase data; test it once.
6. **Supply chain:** Dependabot/Renovate, `pnpm audit` in CI, lockfile review, pin Node (`.nvmrc`).
7. **Docs:** `README.md` (15-minute setup), `docs/architecture.md` (with a diagram), `docs/api.md`, `docs/data-model.md`, `docs/runbook.md` (deploy, rollback, rotating keys, incident basics), `docs/mobile.md`, `docs/safety.md`, `CONTRIBUTING.md`.
8. **Load sanity test:** simulate N=20 members in one room and 50 concurrent rooms (k6 or a Playwright/ws script) against a staging deployment; record findings and ceilings honestly.

**Acceptance (Phase G):** runbook exercised once end-to-end; no P0/P1 items open in `AUDIT.md`; Sentry (or chosen tool) receives a test error with PII scrubbed; documented known limits of each free tier.

---

## 5. DATA MODEL ADDITIONS (starting sketches — refine, don't copy blindly)

All tables: `enable row level security`; add policies + tests. Use `timestamptz`, FK `on delete cascade` where ownership is clear.

```sql
-- C.1 profiles extensions
alter table public.profiles
  add column handle citext unique,                 -- requires citext extension
  add column timezone text not null default 'UTC',
  add column bio text check (char_length(bio) <= 280),
  add column show_activity boolean not null default true,
  add column weekly_goal_minutes int not null default 300;

-- C.2 friendships (order-independent uniqueness)
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_uq on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- C.3 room visibility & kind
alter table public.rooms
  add column visibility text not null default 'private' check (visibility in ('private','friends','link')),
  add column kind text not null default 'group' check (kind in ('group','duo'));

-- C.2 presence heartbeat (global "friends online")
create table public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'online' check (status in ('online','studying','away')),
  room_id uuid references public.rooms(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- C.4 scheduling
create table public.scheduled_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  duration_minutes int not null default 60 check (duration_minutes between 15 and 480),
  timezone text not null,
  recurrence_rule text,                               -- RRULE subset, validated in code
  created_at timestamptz not null default now()
);
create table public.scheduled_session_rsvps (
  scheduled_id uuid references public.scheduled_sessions(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  status text not null check (status in ('going','maybe','declined')),
  primary key (scheduled_id, user_id)
);

-- C.5 chat
create table public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.room_messages (room_id, created_at desc);

-- C.7 notifications & push
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null, payload jsonb not null default '{}'::jsonb,
  read_at timestamptz, created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null,
  user_agent text, created_at timestamptz not null default now()
);

-- C.8 safety
create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.rooms(id) on delete set null,
  message_id bigint, reason text not null, created_at timestamptz not null default now()
);
create table public.room_bans (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- D. review history (analytics + leech detection)
create table public.card_reviews (
  id uuid primary key default gen_random_uuid(),      -- client-generated for idempotent offline sync
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  grade smallint not null check (grade between 0 and 5),
  reviewed_at timestamptz not null default now()
);
create index on public.card_reviews (user_id, reviewed_at desc);
```

**Policy principles to implement and test:** friends can see each other's profile + presence only if `show_activity`; blocked users see nothing of each other; room-scoped tables require `is_room_member`; personal tables require `user_id = auth.uid()`; `join_room` enforces `visibility`, bans, and block lists; storage buckets mirror table RLS.

---

## 6. API ADDITIONS (all Zod-validated, rate-limited, auth-checked)

| Method & Path                                                                                                                                 | Purpose                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `POST /api/sessions/:id/report`                                                                                                               | Retry/re-run a failed report (member)                               |
| `POST /api/rooms/:id/rotate-invite`                                                                                                           | Owner rotates slug                                                  |
| `PATCH /api/rooms/:id`                                                                                                                        | Owner settings (name, durations, visibility, transcription_allowed) |
| `DELETE /api/rooms/:id/members/:userId`                                                                                                       | Owner removes/bans                                                  |
| `GET/PATCH /api/me`                                                                                                                           | Profile, handle, timezone, privacy                                  |
| `GET /api/friends` · `POST /api/friends/requests` · `PATCH /api/friends/requests/:id` · `DELETE /api/friends/:id` · `POST /api/friends/block` | Friends graph                                                       |
| `POST /api/invites`                                                                                                                           | Invite a friend to a room (creates notification + push)             |
| `POST /api/presence`                                                                                                                          | Heartbeat                                                           |
| `GET/POST /api/rooms/:id/schedule` · `POST /api/schedule/:id/rsvp` · `GET /api/schedule/:id/ics`                                              | Scheduling                                                          |
| `GET/POST /api/rooms/:id/messages`                                                                                                            | Chat (also Realtime)                                                |
| `GET /api/notifications` · `POST /api/notifications/read` · `POST/DELETE /api/push/subscribe`                                                 | Notifications & push                                                |
| `POST /api/reports`                                                                                                                           | Report abuse                                                        |
| `POST /api/flashcards` · `PATCH/DELETE /api/flashcards/:id` · `POST /api/flashcards/import`                                                   | Deck management                                                     |
| `POST /api/flashcards/review` (extend)                                                                                                        | Accept client-generated `reviewId` for idempotency                  |
| `POST /api/sessions/:id/quiz` · live quiz via Realtime channel                                                                                | Quiz mode                                                           |
| `POST /api/rooms/:id/files` · signed URLs                                                                                                     | Study materials                                                     |
| `GET /api/me/export` · `DELETE /api/me`                                                                                                       | Data rights                                                         |
| `GET /api/cron/reminders` (secret-protected)                                                                                                  | Scheduled reminders dispatcher                                      |

---

## 7. FREE-TIER & PLATFORM WATCH-LIST (verify current limits in docs)

- **Vercel Hobby:** function duration/timeouts, cron limits, non-commercial-use terms. Report generation must fit; otherwise use the queue approach.
- **Render Free:** web services sleep after inactivity; cold start ~50 s (per `DEPLOY.md`).
- **Supabase Free:** database size, Realtime connection/message limits, storage limits, and **project pausing after inactivity**. Avoid chatty Realtime patterns (hence the heartbeat-table design in C.2).
- **LiveKit Cloud Free:** monthly participant-minute/bandwidth quotas. Show a graceful "voice unavailable" state if exceeded.
- **Groq / Gemini free tiers:** rate limits and daily caps; models get deprecated — keep model names in env (`AI_MODEL`, `TRANSCRIBE_MODEL`), surface a clear error on 404, and never hardcode a model id.
- **Web Push:** iOS requires an installed PWA; behavior differs by browser — document it.
- **Mobile stores:** developer-account fees and review policies are the human's decision and expense.

---

## 8. TESTING STRATEGY (summary)

| Layer          | Tooling                         | Must cover                                                                                                                                                                                                       |
| -------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | Vitest                          | timer math, `advance` idempotency, SM-2/scheduler interface, streaks (+freezes), XP, recurrence & time-zone math, report parsing (valid/fenced/malformed), bytea encode/decode, CSV import parsing, rate limiter |
| Integration    | Supabase CLI + Vitest           | **RLS for every table** (member vs non-member, friend vs stranger, blocked), `join_room` rules (visibility/bans/idempotency), storage policies                                                                   |
| E2E            | Playwright (multi-context)      | timer sync, notes/board sync, session consent + zero-audio-on-decline, end → report, friend invite → join, schedule creation, mobile viewport smoke                                                              |
| Non-functional | Lighthouse CI, axe, load script | a11y ≥ 95, PWA installable, perf budget, load ceilings recorded                                                                                                                                                  |

LLM calls and transcription are **always mocked in CI**; keep fixtures under `tests/fixtures/`.

---

## 9. REPORTING PROTOCOL

At the end of **each phase**, append to `PROGRESS.md`:

1. What shipped (bullet list with file paths).
2. Acceptance criteria — each marked ✅ verified / ⚠️ partially / ❌ not done, with _how_ it was verified.
3. Known issues / follow-ups.
4. Commands the human can run to see it working.
5. Anything added to `HUMAN_TODO.md`.

Then **stop and wait for a human "continue"** only if a phase has a ❌ on a must-have item or needs a human-only step to proceed. Otherwise continue into the next phase.

---

## 10. HUMAN-ONLY TASKS (seed list for `HUMAN_TODO.md` — refine with exact steps)

1. Create/confirm accounts + keys: Supabase, LiveKit Cloud, Groq, Google AI Studio (Gemini), Vercel, Render (or chosen collab host), Upstash Redis (free), Sentry (optional).
2. Supabase: run all migrations; enable Email + Google + Anonymous sign-ins; add redirect URLs (localhost + production + mobile deep-link scheme); create Storage buckets as specified by migrations.
3. Generate VAPID keys for Web Push (provide the exact command) and add to env.
4. Set production env vars on Vercel/Render; set cron secrets.
5. Custom domain (optional) + DNS + update Supabase redirect list.
6. Mobile: Google Play developer account and/or Apple Developer Program, signing keys, store listings, privacy policy URL, support email (human decision & cost).
7. Review and approve final privacy policy + terms (the agent may draft; a human must approve).
8. Real-device testing: at least one Android phone, one iPhone, two different networks.

---

## 11. DEFINITION OF DONE (WHOLE PROJECT)

- Phases A–G acceptance criteria met (or explicitly deferred by the human in `DECISIONS.md`).
- CI green: typecheck, lint, format, unit, RLS integration, build, Playwright smoke, Lighthouse thresholds.
- **No secrets in the repo or client bundle**; service role key only in server environments (CI-enforced).
- RLS enabled and **tested** on every public table and storage bucket.
- App boots with missing optional keys and degrades gracefully; `.env.example`, `DEPLOY.md`, README, and `docs/*` agree with the code.
- A new developer can run the full stack locally in **under 15 minutes** following the README.
- A real two-person, two-time-zone test (human-run) succeeds: friend request → invite → voice + timer + notes + board → session report → flashcards → scheduled recurring session reminder.
- README and landing page honestly state limitations (client-enforced focus mute, free-tier cold starts, transcription accuracy, platform-specific push behavior).

---

## 12. FIRST ACTIONS (do these now, in order)

1. Read `STUDY_ROOM_OS_SPEC.md`, `AUDIT.md`, `DEPLOY.md`, `README.md`, and every migration in `supabase/migrations/`.
2. Run install → typecheck → lint → test → build; capture results.
3. Produce the new `AUDIT.md` (Phase A, task 2) and create `PROGRESS.md`, `DECISIONS.md`, `HUMAN_TODO.md`.
4. Fix the report pipeline and env handling (Phase A, tasks 3–4) — these are the most likely to silently break the core promise of the product.
5. Proceed through the phases in order, following §0 rules and §9 reporting.

**Begin with Phase A.**
