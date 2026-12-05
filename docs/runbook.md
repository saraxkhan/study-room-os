# Operations Runbook

## 1. Deployment Summary (`$0` Free Tiers)

- **Web App (`apps/web`)**: Deploy on **Vercel Hobby** (Root Directory: `apps/web`). Configure environment variables per `.env.example`.
- **Collab Server (`apps/collab`)**: Deploy on **Render Free** (`render.yaml`). Health probe endpoint: `GET /health`.
- **Database / Auth / Storage (`supabase/`)**: Supabase Free Project. Apply `supabase/ALL_MIGRATIONS.sql` in SQL Editor or `supabase db push`.

---

## 2. Free-Tier Ceilings & Known Limits

| Provider               | Free Tier Limit                                                                                    | Mitigation in Study Room OS                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Render Free**        | Sleeps after 15m idle (~30–50s cold start); 750 hrs/month                                          | Client `useYDoc.ts` detects slow connect (`>1.5s`), pings `/health` with exponential backoff (`lib/retry.ts`), and shows `"Waking up the room workspace…"`.                               |
| **Supabase Free**      | 500 MB DB, 1 GB Storage, pauses after 7 days zero API traffic, 200 concurrent Realtime connections | Snapshot compaction (`compactYjsState`) + 512 KB/2 MB document size logs; 10 MB upload cap on `room-files`; 60s visibility-paused presence heartbeats; single per-room presence channels. |
| **Vercel Hobby**       | 100 GB bandwidth, 10s–60s serverless function timeout                                              | AI endpoints set `maxDuration = 60`; transcripts chunked via map-reduce when >12k chars; `ai_usage_daily` hard caps daily requests.                                                       |
| **LiveKit Cloud Free** | Limited participant minutes / concurrent tracks                                                    | Audio-only voice (`video: false`), manual opt-in mic + focus-mode auto-mute.                                                                                                              |
| **Gemini / Groq Free** | Strict RPM / RPD quotas                                                                            | `checkAndRecordAiUsage` enforces `AI_DAILY_USER_CAP` (default 40) and `AI_DAILY_ROOM_CAP` (default 120) before calling upstream APIs.                                                     |

---

## 3. Rollback Procedure

1. **Web (Vercel):** Vercel Dashboard → Deployments → select previous passing deployment → **Promote to Production**.
2. **Collab (Render):** Render Dashboard → `study-room-collab` → **Rollback to previous deploy**.
3. **Database:** Migrations are strictly forward-only. To revert application behavior cleanly without dropping customer data, deploy a backward-compatible additive migration rather than modifying historical SQL files.

---

## 4. Backup & Restore Procedure

### Automated / Scheduled Logical Backup (Supabase Direct Postgres)

With `SUPABASE_DB_URL` (Direct Connection String):

```bash
# Export schema + data
pg_dump "$SUPABASE_DB_URL" --no-owner --no-acl -F c -f backup_$(date +%Y%m%d).dump

# Restore into clean database
pg_restore --no-owner --no-acl --dbname="$TARGET_DB_URL" backup_YYYYMMDD.dump
```

Individual users can always export all personal data in JSON format via `/settings` → `GET /api/me/export`.

---

## 5. Key Rotation

1. **`SUPABASE_SERVICE_ROLE_KEY`**: Regenerate in Supabase Dashboard → Settings → API. Update immediately in Vercel (`apps/web`) and Render (`apps/collab`) and redeploy both services simultaneously.
2. **`LIVEKIT_API_SECRET` / `GEMINI_API_KEY` / `GROQ_API_KEY`**: Rotate in provider console, update Vercel env vars, trigger redeploy.
3. **`VAPID_PRIVATE_KEY` / `NEXT_PUBLIC_VAPID_PUBLIC_KEY`**: Rotating VAPID keys invalidates existing browser `push_subscriptions`; truncate/prompt re-subscribe if rotated.
4. **`CRON_SECRET`**: Rotate in Vercel and update scheduled cron caller header (`Authorization: Bearer <CRON_SECRET>`).

---

## 6. Load Sanity Check

Run against a local or staging server:

```bash
WEB_URL=https://your-staging.vercel.app COLLAB_URL=https://your-collab.onrender.com node scripts/load-sanity.mjs
```

Verify exit code `0`, `failures === 0`, and check reported `p50Ms`/`p95Ms`.
