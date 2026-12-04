# Security Policy & Threat Model

## Architecture & Trust Boundaries

1. **Row Level Security (RLS):**
   - Every table in `public` has RLS enabled (`0002_rls.sql`).
   - `room_documents` (Yjs CRDT binary state) has RLS enabled with **no** client policies, restricting reads/writes exclusively to the server (`apps/collab` and `apps/web` API routes using the service role key after membership verification).
   - Server-authoritative tables (`room_timers`, `sessions`, `transcript_segments`, `session_reports`, `flashcards`, `focus_logs`) are read-only for room members and written exclusively by server routes via `createAdminClient()` after `requireMember()` / `requireSessionMember()`.

2. **Service Role Isolation:**
   - `SUPABASE_SERVICE_ROLE_KEY` and `apps/web/lib/supabase/admin.ts` are marked `import 'server-only'` and enforced in CI via `pnpm security:check`, which fails if any `'use client'` file references `SUPABASE_SERVICE_ROLE_KEY` or `lib/supabase/admin`.

3. **Invite Links:**
   - Room invite slugs are 16-character random hex strings (`20261004200428_increase_slug_entropy.sql`).
   - Joining a room is only possible through the `join_room` RPC (authenticated users, including anonymous guests via `/r/[slug]`).

4. **AI & Audio Privacy:**
   - Room transcription is disabled by default (`rooms.transcription_allowed = false`) and requires explicit room owner opt-in plus per-participant consent via `ConsentDialog`.
   - Declining consent sends zero audio frames.
   - Audio chunks are sent only during break phases, transcribed in memory via Groq Whisper, and never persisted to disk or object storage.
   - LLM prompts include participant display names, never user email addresses.

5. **Known Limitations:**
   - Focus-mode microphone muting is enforced client-side via the LiveKit SDK (`VoicePanel.tsx`). A modified client could unmute during a focus block.

## Reporting a Vulnerability

If you discover a security vulnerability, please do **not** open a public issue with exploit details. Contact the repository maintainer privately via GitHub Security Advisories or email the repository owner directly.
