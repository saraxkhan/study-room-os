# HTTP API Reference

All API handlers use the unified `route()` wrapper (`apps/web/lib/api.ts`), validate JSON bodies with Zod, enforce Supabase Auth (`requireUser`, `requireMember`, or `requireSessionMember`), and return consistent `{ error }` JSON responses.

## Health & Capabilities

- `GET /api/health` — Public web health check (`{ ok: true, service: 'web', timestamp }`).
- `GET /api/capabilities` — Reports configured optional capabilities (`voice`, `transcription`, `reports`, `push`).
- `GET /api/time` — Server epoch timestamp for client clock-skew calculation.

## Rooms, Timer & Live Collaboration

- `GET / POST /api/rooms` — List member rooms or create a new room + owner membership + initial timer.
- `POST /api/rooms/join` — Join via invite slug/code (`resolve_room_slug` + `join_room` RPC), creating anonymous session if requested.
- `GET / PATCH / DELETE /api/rooms/[roomId]` — Fetch room + members + active session; owner-only settings (`focus_mode`, `visibility`, `require_card_approval`, `emoji`, `banner_color`) or room deletion.
- `POST /api/rooms/[roomId]/rotate-invite` — Owner rotates room slug (`rotate_room_slug`).
- `DELETE /api/rooms/[roomId]/members/[userId]` — Remove room member (owner).
- `POST /api/rooms/[roomId]/ban` — Ban member and revoke membership (owner).
- `POST /api/rooms/[roomId]/timer` — Atomic CAS Pomodoro transition (`start`, `pause`, `resume`, `skip`, `reset`, `advance`), logs `focus_logs` and awards calm XP/achievements.
- `GET / POST /api/rooms/[roomId]/activity` — Read paginated activity events or emit throttled `note_edited` / `board_edited`.
- `GET / POST /api/rooms/[roomId]/messages` & `DELETE /api/rooms/[roomId]/messages/[messageId]` — Persistent room chat (soft delete by author/owner).
- `GET / POST /api/rooms/[roomId]/schedule` — Create/list recurring or one-off study sessions.
- `POST /api/rooms/[roomId]/files` & `DELETE /api/rooms/[roomId]/files/[fileId]` — Upload/list/remove PDF & image study materials (10 MB max, member-scoped signed URLs).
- `POST /api/rooms/[roomId]/assistant` — Quota-guarded AI study assistant grounded in room notes/board labels (`429` if daily cap reached).

## Sessions, Transcription, Reports & Quizzes

- `POST /api/rooms/[roomId]/sessions` — Start or return active study session.
- `POST /api/sessions/[sessionId]/transcribe` — Break-only Groq Whisper audio transcription (returns `400` during focus, `503` if unconfigured).
- `POST /api/sessions/[sessionId]/end` — Ends session, saves `notes_snapshot`, creates/updates `session_reports`, and runs `generateReportForSession()`.
- `GET / POST /api/sessions/[sessionId]/report` — Fetch report & flashcards or retry failed/pending report (`409` if already processing/ready).
- `POST /api/sessions/[sessionId]/actions` — Toggle per-user action-item checkbox.
- `POST /api/sessions/[sessionId]/approve-cards` — Bulk approve draft AI flashcards from session report.
- `POST /api/sessions/[sessionId]/quiz` — Generate 5–8 MCQ/short-answer live quiz questions from session report/cards.

## Spaced Repetition, Search & Analytics

- `GET / POST /api/flashcards` — List room flashcards or create card (`created_by = auth.uid()`).
- `PATCH / DELETE /api/flashcards/[id]` — Edit card or approve/reject draft card.
- `POST /api/flashcards/import` — Bulk CSV / Anki TSV import with Jaccard deduplication.
- `GET /api/flashcards/export` — Export approved room deck as RFC 4180 CSV.
- `POST /api/flashcards/review` — SM-2 review endpoint supporting idempotent `reviewId` for offline IndexedDB queue syncing.
- `POST /api/flashcards/restore` — Undo last review rating.
- `GET /api/search?q=...` — RLS-aware Postgres full-text search across flashcards, reports, and `notes_snapshot`.

## Identity, Social, Push & Gamification

- `GET / PATCH / DELETE /api/me` & `GET /api/me/export` — Profile settings, preferences, GDPR JSON export, full account deletion.
- `POST /api/onboarding/sample` — Create private Demo Study Room with starter flashcards.
- `POST /api/presence` — Global online/studying heartbeat.
- `GET /api/friends`, `POST / DELETE /api/friends/[id]`, `POST /api/friends/requests`, `PATCH /api/friends/requests/[id]`, `POST /api/friends/block`, `POST /api/friends/link` — Friend graph, invite links, blocking.
- `POST /api/invites` — Invite friend to room or create/reuse 1:1 `duo` room.
- `GET /api/leaderboard` — Opt-in friends-only weekly focus hours leaderboard (`get_friends_weekly_leaderboard()`).
- `GET /api/notifications`, `POST /api/notifications/read`, `POST /api/push/subscribe`, `GET / POST /api/cron/reminders` — In-app alerts, VAPID Web Push, T-15/T-0 session reminders.
- `POST /api/reports` — Safety abuse reports.
- `POST /api/livekit/token` — LiveKit access token minting for room members (`503` if LiveKit unconfigured).
