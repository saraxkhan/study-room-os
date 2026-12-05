# Architecture — Study Room OS

Study Room OS runs as a monorepo with two runtime processes (`apps/web` and `apps/collab`), backed by Supabase Postgres/Auth/Realtime/Storage and LiveKit WebRTC.

## System Topology

```mermaid
flowchart LR
  Client["Browser / PWA / Capacitor Shell"] -->|"HTTPS + Cookies / REST"| Web["apps/web (Next.js 15 / Vercel Hobby)"]
  Client -->|"WSS + Supabase JWT (Yjs CRDT)"| Collab["apps/collab (Hocuspocus / Render Free)"]
  Client -->|"WebRTC SFU"| LiveKit["LiveKit Cloud"]
  Client -->|"Realtime Channels / Presence / Broadcast"| SupabaseRT["Supabase Realtime"]

  Web -->|"User JWT (RLS) & Admin Client (Server-Only)"| DB["Supabase Postgres + Storage"]
  Collab -->|"Verify JWT + Fetch/Store Compacted bytea"| DB
  Web -->|"Break-Only Audio (In-Memory)"| Groq["Groq Whisper"]
  Web -->|"Structured Summary / Quiz / Assistant"| LLM["Gemini / Optional Provider"]
  Web -->|"Rate Limit Sliding Window"| Redis["Upstash Redis (Optional Fallback: Memory)"]
  Web -->|"VAPID Encrypted Alerts"| Push["Web Push Endpoints"]
```

## Key Architectural Invariants

1. **Authoritative Postgres & RLS:** Every table has Row Level Security enabled (`0002_rls.sql` + additive migrations). Client code holds only `NEXT_PUBLIC_SUPABASE_ANON_KEY`; `SUPABASE_SERVICE_ROLE_KEY` is enforced server-only by `scripts/check-security.mjs` (`pnpm security:check`).
2. **CRDT Collaboration Isolation:** Shared notes (`roomId:notes`, Tiptap + Yjs) and shared whiteboards (`roomId:board`, tldraw + HTML5 canvas fallback) synchronize through Hocuspocus (`apps/collab`). Hocuspocus authenticates Supabase JWTs via `getUser(token)` + `room_members` check and compacts Yjs snapshots (`compactYjsState`) before writing `bytea` into `room_documents`.
3. **Server-Authoritative Pomodoro Timer:** Timer phase/status/cycle live in `room_timers` updated exclusively via Compare-And-Swap (`eq('cycle', current.cycle).eq('status', current.status)`) on `/api/rooms/[roomId]/timer`. Clients compute local countdowns against `/api/time` clock offset.
4. **Consent-First Ephemeral Transcription:** Break-only 30-second microphone slices upload in memory to Groq Whisper during breaks only; transcripts are stored in `transcript_segments` with speaker display names and never persisted as audio files.
5. **Graceful `$0` Degradation:** Missing optional keys (`LIVEKIT_*`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_*`, `VAPID_PRIVATE_KEY`, `SENTRY_DSN`) disable only the dependent feature cleanly via `/api/capabilities` without crashing server boot.
