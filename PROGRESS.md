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
