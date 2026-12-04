# Study Room OS

**Study with friends, even when you're not in the same city.**

A collaborative virtual study room built as a `$0` free-tier-deployable pnpm monorepo (`apps/web`, `apps/collab`, `supabase/`).

## Quick Start (Local Development)

1. **Install dependencies** (requires Node `>= 22` and `pnpm@9`):
   ```bash
   pnpm install
   ```
2. **Configure environment variables**:
   - Copy `.env.example` to `apps/web/.env.local` and fill in your Supabase URL, anon key, and service role key.
   - Copy `.env.example` (or the `apps/collab` vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `COLLAB_PORT=1234`) to `apps/collab/.env`.
   - **Optional keys** (`GEMINI_API_KEY`, `GROQ_API_KEY`, `LIVEKIT_*`, `UPSTASH_REDIS_REST_*`): the app boots cleanly without them; voice and AI endpoints return `503` and degrade gracefully in the UI.
3. **Apply database migrations**:
   - Run the files in `supabase/migrations/` in order (or paste `supabase/ALL_MIGRATIONS.sql` into the Supabase SQL Editor).
   - Enable **Email** and **Anonymous** sign-ins in Supabase Auth → Providers.
4. **Run web + collab servers**:
   ```bash
   pnpm dev
   ```

## Scripts

- `pnpm typecheck` — TypeScript strict check across `apps/web` and `apps/collab`
- `pnpm lint` — ESLint across workspaces
- `pnpm format:check` / `pnpm format` — Prettier formatting check/write
- `pnpm security:check` — verifies `SUPABASE_SERVICE_ROLE_KEY` and `admin.ts` are never referenced in client components
- `pnpm test` — Vitest unit tests (and RLS integration tests when `SUPABASE_TEST_URL` is configured)
- `pnpm build` — Production build for `apps/collab` and `apps/web`

## Known Limitations (Current)

- **Focus-mode mute is client-enforced:** LiveKit participants are muted via client SDK during running focus blocks.
- **Render Free collab server cold starts:** Free-tier WebSocket instances sleep after ~15 minutes of inactivity (~50s wake-up).
- **Transcription privacy:** Opt-in per session with per-participant consent; audio is transcribed in memory via Groq Whisper during break phases and never persisted.
- **Rate limiting:** Uses Upstash Redis REST when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set; otherwise falls back to an in-memory sliding-window limiter (single-instance only).

See [`DEPLOY.md`](./DEPLOY.md) for deployment instructions and [`SECURITY.md`](./SECURITY.md) for the security model.
