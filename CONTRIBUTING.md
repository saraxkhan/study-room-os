# Contributing to Study Room OS

Thank you for contributing!

## Local Setup (< 15 Minutes)

See [README.md](./README.md) for prerequisite versions (Node `>= 22`, `pnpm@9.15.9`) and environment setup.

## Engineering Rules

1. **Strict Type Safety & Security:** Never commit `SUPABASE_SERVICE_ROLE_KEY`, import `lib/supabase/admin` in any `'use client'` module, or introduce unapproved `any` casts.
2. **Forward-Only Migrations:** Never modify existing timestamped SQL files under `supabase/migrations/`. Add a new migration and run `node scripts/build-migrations.mjs` to update `supabase/ALL_MIGRATIONS.sql`.
3. **Every Change Must Pass the Verification Gate:**
   ```bash
   pnpm security:check && pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
   ```
4. **Conventional Commits:** Prefix commit messages with `feat(...)`, `fix(...)`, `docs(...)`, or `chore(...)`.
5. **Document Architecture Trade-Offs:** Add an ADR entry in [DECISIONS.md](./DECISIONS.md) whenever introducing a dependency or changing persistence/sync guarantees.
