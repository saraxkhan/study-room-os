# Data Model & Migrations

All schema migrations reside in `supabase/migrations/` in strict forward-only chronological order and combine cleanly into `supabase/ALL_MIGRATIONS.sql` via `node scripts/build-migrations.mjs`.

## Migrations Index

1. `0001_init.sql` — Core tables (`profiles`, `rooms`, `room_members`, `room_timers`, `sessions`, `room_documents`, `transcript_segments`, `session_reports`, `flashcards`, `card_progress`, `activity_events`, `focus_logs`, `daily_focus` view) and core RPCs (`is_room_member`, `join_room`, `get_due_cards`).
2. `0002_rls.sql` — RLS enablement and policies across all core tables (`room_documents` locked to service role).
3. `0003_realtime.sql` — Postgres Realtime publication for `room_timers`, `activity_events`, `session_reports`, `sessions`.
4. `20261004195937_resolve_room_slug.sql` & `20261004200428_increase_slug_entropy.sql` — Slug resolution & 6-byte invite code entropy.
5. `20261205000100_phase_b_room_settings_and_actions.sql` — `rotate_room_slug`, `members_remove_owner`, `session_action_checks`, room/session filters on `get_due_cards`.
6. `20261205000200_phase_c_social_layer.sql` — `profiles` social fields, `friendships`, `friend_links`, `user_presence`, `room_invites`, `room_bans`, `scheduled_sessions`, `scheduled_session_rsvps`, `scheduled_reminder_logs`, `room_messages`, `notifications`, `notification_prefs`, `push_subscriptions`, `user_reports`, `avatars` bucket.
7. `20261205000300_phase_d_study_engine.sql` — `rooms.require_card_approval`, `flashcards.{approved, created_by}`, `card_reviews`, `room_files` + `room-files` bucket, `ai_usage_daily` (service-role only), `sessions.notes_snapshot`, GIN FTS indexes, `search_study_content`.
8. `20261205000400_phase_e_engagement.sql` — `profiles.{xp, leaderboard_opt_in, theme_pref, accent_pref, avatar_frame, locale, onboarding_completed}`, `rooms.{emoji, banner_color}`, `user_achievements`, `get_friends_weekly_leaderboard()`.
9. `20261205000500_phase_g_indexes.sql` — Composite query performance indexes on `activity_events`, `focus_logs`, and `flashcards`.

## Security Guarantees

- Zero direct client read/write access to `room_documents` or `ai_usage_daily` (service-role only).
- Blocking (`friendships.status = 'blocked'`) prevents joining rooms, hides presence, and excludes blocked users from leaderboards.
- `daily_focus` view enforces `security_invoker = true`.
