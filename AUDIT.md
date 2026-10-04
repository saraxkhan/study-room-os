# Study Room OS Audit

## Spec Audit Table

| Spec Section | Status | File(s) | Notes |
|---|---|---|---|
| 8.1 Rooms & Presence | **Partial** | `apps/web/app/api/rooms/route.ts` (Missing), `CreateRoomDialog.tsx` | Room creation is done client-side directly hitting the DB instead of via API route. Presence Stack is implemented. Activity Feed is only partly implemented (heatmap exists, but room event sidebar feed is missing). |
| 8.2 Collaboration | **Done** | `apps/collab/src/*`, `NotesEditor.tsx`, `Whiteboard.tsx` | Yjs backend (Hocuspocus), Tiptap, and tldraw implemented correctly. Auth checks membership. |
| 8.3 Timer | **Done** | `lib/timer/compute.ts`, `apps/web/app/api/rooms/[roomId]/timer/route.ts` | Fully implemented, server authoritative, robust state machine logic. |
| 8.4 Voice & Focus | **Partial** | `VoicePanel.tsx`, `api/livekit/token/route.ts` | Implemented and focus muting works client-side. Rate limiting exists on the token route using `rateLimit` but the spec says "an in-memory limiter is fine for v1" - wait, actually `rateLimit` was added in a checkpoint. Needs verification if the `rateLimit` function uses in-memory or Redis. |
| 8.5 AI Layer | **Missing/Partial** | `api/sessions/[sessionId]/transcribe/route.ts` (Missing), `report/generate/route.ts`, `ConsentDialog.tsx` (Missing) | The transcribe endpoint, chunked capture via `MediaRecorder`, and consent dialog are entirely missing. The report generation route uses `@google/genai` (Gemini) but it asks for markdown instead of validating JSON output via Zod, doesn't retry, and doesn't insert flashcards. |
| 8.6 Spaced Repetition | **Partial** | `lib/srs/sm2.ts`, `/study/page.tsx` (Missing), `api/flashcards/review/route.ts` (Missing) | The `sm2` math function exists and is tested, but the actual study UI (`/study`), the review API endpoint, and the usage of the `get_due_cards` RPC are completely missing. |
| 8.7 Dashboard & Streaks | **Partial** | `app/dashboard/page.tsx`, `lib/streaks.ts` | Streaks logic exists and heatmap exists. However, the heatmap is in the room sidebar instead of the dashboard, and per-room stats (total focus hours) are missing. Need to decide if heatmap should be per-user on dashboard or per-room. |
| 8.8 Session Replay | **Missing** | `/room/[roomId]/replay/[sessionId]/page.tsx` (Missing) | Not implemented. (Skipped for now per instructions to focus on gaps in 8.1-8.8 minus replay unless explicitly asked). |
| 6 Schema + RLS | **Partial** | `0001_init.sql`, `0002_rls.sql`, `CreateRoomDialog.tsx` | RLS is enabled on all tables. However, a security flaw exists: `CreateRoomDialog.tsx` directly inserts into `rooms`, relying on RLS, rather than calling the required API. |
| 12 Tests | **Partial** | `apps/web/tests/unit/` | Unit tests exist for timer, sm2, streaks. However, there are no tests for Zod report parsing, no RLS integration tests, and no Playwright smoke tests. |
| 13 Deployment | **Partial** | `README.md`, `.env.example`, `api/sessions/*/transcribe` | Rate limiting is needed on transcribe. README needs updating with setup, architecture, and known limitations (client-side mute). |

---

## Specific Audit Questions

1. **SUPABASE_SERVICE_ROLE_KEY Exposure**
   - **Status:** SECURE. It is imported in `apps/web/lib/supabase/admin.ts` which has the `'server-only'` directive, and `apps/web/lib/env.server.ts` which is a server module. It is not exposed to the client.
2. **Tables and RLS**
   - **Status:** RLS ENABLED. All tables defined in `0001_init.sql` have corresponding `enable row level security` statements in `0002_rls.sql`. `room_documents` has RLS enabled but no policies, effectively restricting all access to service-role only (as intended).
3. **Join Gate Implementation (/r/[slug])**
   - **Status:** CORRECT. It uses the RPC `supabase.rpc('join_room', { p_slug: slug })` which safely inserts the member.
4. **Collab Server Auth**
   - **Status:** CORRECT. In `apps/collab/src/auth.ts`, `onAuthenticate` verifies the token (`supabase.auth.getUser`) AND queries `room_members` to confirm the user has access to the room.
5. **LLM Provider and Validation**
   - **Status:** FLAWED. The LLM provider is Gemini (`@google/genai`). However, the strict JSON generation, Zod validation, and single-retry logic from the spec are completely missing. It currently just asks Gemini for a markdown string and bypasses flashcard generation entirely.
