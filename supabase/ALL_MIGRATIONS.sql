-- ============================================================================
-- Study Room OS: Consolidated Database Migration for Fresh Supabase Project
-- Auto-generated from supabase/migrations/*.sql
-- ============================================================================

-- ============================================================================
-- 1. Source: supabase/migrations/0001_init.sql
-- ============================================================================

-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  avatar_url text,
  color text not null default '#6366f1',          -- cursor / presence colour
  name_set boolean not null default false,        -- has the user confirmed a display name?
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, color)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',
             split_part(coalesce(new.email, 'guest'), '@', 1), 'Student'),
    (array['#6366f1','#22c55e','#f59e0b','#ec4899','#06b6d4','#ef4444','#a855f7'])
      [1 + floor(random() * 7)::int]
  );
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============ ROOMS ============
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default substr(replace(gen_random_uuid()::text,'-',''),1,8),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  focus_mode boolean not null default true,         -- auto-mute during focus
  focus_seconds int not null default 1500 check (focus_seconds between 60 and 7200),
  break_seconds int not null default 300  check (break_seconds between 60 and 3600),
  transcription_allowed boolean not null default false,  -- owner opt-in for AI transcription
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index on public.room_members (user_id);

-- ============ TIMER (server-authoritative; written ONLY via service role) ============
create table public.room_timers (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  phase text not null default 'idle' check (phase in ('idle','focus','break')),
  status text not null default 'stopped' check (status in ('stopped','running','paused')),
  phase_started_at timestamptz,           -- server time when the running phase began
  phase_duration_seconds int not null default 1500,
  remaining_at_pause int,                 -- seconds left when paused
  cycle int not null default 0,           -- increments each phase change (idempotency token)
  updated_at timestamptz not null default now()
);

-- ============ SESSIONS ============
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  started_by uuid not null references public.profiles(id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  transcription_on boolean not null default false
);
-- only one active session per room
create unique index one_active_session_per_room
  on public.sessions (room_id) where ended_at is null;
create index on public.sessions (room_id, started_at desc);

-- ============ COLLAB DOCUMENT STATE (Yjs binary; service role only) ============
create table public.room_documents (
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null check (name in ('notes','board')),
  state bytea not null,
  updated_at timestamptz not null default now(),
  primary key (room_id, name)
);

-- ============ TRANSCRIPT + REPORT ============
create table public.transcript_segments (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  speaker_id uuid references public.profiles(id),
  text text not null,
  offset_seconds int not null default 0,   -- seconds since session start
  created_at timestamptz not null default now()
);
create index on public.transcript_segments (session_id, offset_seconds);

create table public.session_reports (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','ready','failed')),
  summary text,
  key_concepts jsonb not null default '[]'::jsonb,   -- [{name, definition, related:[names]}]
  action_items jsonb not null default '[]'::jsonb,   -- [{text}]
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ FLASHCARDS + SPACED REPETITION ============
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  topic text,
  front text not null,
  back text not null,
  created_at timestamptz not null default now()
);
create index on public.flashcards (room_id);

create table public.card_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  ease real not null default 2.5,
  interval_days int not null default 0,
  repetitions int not null default 0,
  due_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  primary key (user_id, card_id)
);
create index on public.card_progress (user_id, due_at);

-- ============ ACTIVITY FEED + FOCUS LOGS ============
create table public.activity_events (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in
    ('joined','left','timer_started','timer_paused','timer_resumed','timer_skipped',
     'phase_changed','note_edited','board_edited','session_started','session_ended','message')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.activity_events (room_id, created_at desc);
create index on public.activity_events (session_id, created_at);

create table public.focus_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  day date not null default (now() at time zone 'utc')::date,
  focus_seconds int not null check (focus_seconds > 0),
  created_at timestamptz not null default now()
);
create index on public.focus_logs (user_id, day);

create view public.daily_focus with (security_invoker = true) as
  select user_id, day, sum(focus_seconds)::int as focus_seconds
  from public.focus_logs group by user_id, day;

-- ============ HELPER FUNCTIONS ============
create or replace function public.is_room_member(rid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.room_members where room_id = rid and user_id = auth.uid()
  );
$$;

-- Rooms: add owner as member + create timer row automatically
create or replace function public.handle_new_room()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.room_members (room_id, user_id, role) values (new.id, new.owner_id, 'owner');
  insert into public.room_timers (room_id, phase_duration_seconds) values (new.id, new.focus_seconds);
  return new;
end $$;

create trigger on_room_created
after insert on public.rooms
for each row execute function public.handle_new_room();

-- Join by invite slug (the ONLY way to become a member)
create or replace function public.join_room(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare rid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into rid from public.rooms where slug = p_slug;
  if rid is null then raise exception 'room not found'; end if;
  insert into public.room_members (room_id, user_id) values (rid, auth.uid())
    on conflict do nothing;
  return rid;
end $$;
revoke all on function public.join_room(text) from public, anon;
grant execute on function public.join_room(text) to authenticated;

-- Cards due for the current user (RLS applies: security invoker)
create or replace function public.get_due_cards(p_limit int default 20)
returns table (card_id uuid, room_id uuid, topic text, front text, back text,
               ease real, interval_days int, repetitions int)
language sql stable security invoker set search_path = public as $$
  select f.id, f.room_id, f.topic, f.front, f.back,
         coalesce(p.ease, 2.5::real), coalesce(p.interval_days, 0), coalesce(p.repetitions, 0)
  from public.flashcards f
  left join public.card_progress p on p.card_id = f.id and p.user_id = auth.uid()
  where p.card_id is null or p.due_at <= now()
  order by coalesce(p.due_at, f.created_at)
  limit p_limit;
$$;

-- ============================================================================
-- 2. Source: supabase/migrations/0002_rls.sql
-- ============================================================================

alter table public.profiles            enable row level security;
alter table public.rooms               enable row level security;
alter table public.room_members        enable row level security;
alter table public.room_timers         enable row level security;
alter table public.sessions            enable row level security;
alter table public.room_documents      enable row level security;  -- no policies = service role only
alter table public.transcript_segments enable row level security;
alter table public.session_reports     enable row level security;
alter table public.flashcards          enable row level security;
alter table public.card_progress       enable row level security;
alter table public.activity_events     enable row level security;
alter table public.focus_logs          enable row level security;

-- profiles: you can read profiles of people who share a room with you, and yourself
create policy "profiles_select" on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from public.room_members a
    join public.room_members b on a.room_id = b.room_id
    where a.user_id = auth.uid() and b.user_id = profiles.id)
);
create policy "profiles_update_own" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- rooms
create policy "rooms_select" on public.rooms for select
  using (public.is_room_member(id) or owner_id = auth.uid());
create policy "rooms_insert" on public.rooms for insert
  with check (owner_id = auth.uid());
create policy "rooms_update_owner" on public.rooms for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "rooms_delete_owner" on public.rooms for delete
  using (owner_id = auth.uid());

-- room_members (inserts happen only via join_room / triggers)
create policy "members_select" on public.room_members for select
  using (public.is_room_member(room_id));
create policy "members_leave" on public.room_members for delete
  using (user_id = auth.uid() and role <> 'owner');

-- timers: read-only for members (writes via service role in API route)
create policy "timers_select" on public.room_timers for select
  using (public.is_room_member(room_id));

-- sessions: members read; writes via API (service role)
create policy "sessions_select" on public.sessions for select
  using (public.is_room_member(room_id));

-- transcripts / reports / flashcards: members read
create policy "transcripts_select" on public.transcript_segments for select
  using (public.is_room_member(room_id));
create policy "reports_select" on public.session_reports for select
  using (public.is_room_member(room_id));
create policy "flashcards_select" on public.flashcards for select
  using (public.is_room_member(room_id));

-- card progress: strictly personal, and only for cards in rooms you belong to
create policy "progress_select" on public.card_progress for select
  using (user_id = auth.uid());
create policy "progress_upsert" on public.card_progress for insert
  with check (user_id = auth.uid() and exists (
    select 1 from public.flashcards f
    where f.id = card_id and public.is_room_member(f.room_id)));
create policy "progress_update" on public.card_progress for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- activity: members read; members can insert their own events
create policy "activity_select" on public.activity_events for select
  using (public.is_room_member(room_id));
create policy "activity_insert" on public.activity_events for insert
  with check (user_id = auth.uid() and public.is_room_member(room_id));

-- focus logs: personal read; writes via service role
create policy "focus_select_own" on public.focus_logs for select
  using (user_id = auth.uid());

-- ============================================================================
-- 3. Source: supabase/migrations/0003_realtime.sql
-- ============================================================================

alter publication supabase_realtime add table
  public.room_timers, public.activity_events, public.sessions, public.session_reports;

-- ============================================================================
-- 4. Source: supabase/migrations/20261004195937_resolve_room_slug.sql
-- ============================================================================

-- Replace API route with a secure RPC
CREATE OR REPLACE FUNCTION public.resolve_room_slug(p_slug text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_room_id uuid;
BEGIN
  SELECT id INTO v_room_id FROM rooms WHERE slug = p_slug;
  RETURN v_room_id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_room_slug(text) FROM public;
GRANT EXECUTE ON FUNCTION public.resolve_room_slug(text) TO anon, authenticated;

-- ============================================================================
-- 5. Source: supabase/migrations/20261004200428_increase_slug_entropy.sql
-- ============================================================================

-- Increase room slug entropy to 16 chars
ALTER TABLE public.rooms
ALTER COLUMN slug SET DEFAULT substr(replace(gen_random_uuid()::text,'-',''), 1, 16);

-- Regenerate existing slugs
UPDATE public.rooms
SET slug = substr(replace(gen_random_uuid()::text,'-',''), 1, 16);

-- ============================================================================
-- 6. Source: supabase/migrations/20261205000100_phase_b_room_settings_and_actions.sql
-- ============================================================================

-- Phase B: Room settings (slug rotation, member removal), action-item checks, and room/session due-card filtering

-- 1. Owner-only invite slug rotation RPC
create or replace function public.rotate_room_slug(p_room_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select owner_id into v_owner from public.rooms where id = p_room_id;
  if v_owner is null then
    raise exception 'room not found';
  end if;
  if v_owner <> auth.uid() then
    raise exception 'forbidden';
  end if;

  v_slug := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  update public.rooms set slug = v_slug where id = p_room_id;
  return v_slug;
end $$;

revoke all on function public.rotate_room_slug(uuid) from public, anon;
grant execute on function public.rotate_room_slug(uuid) to authenticated;

-- 2. Allow room owner to remove non-owner members
create policy "members_remove_owner" on public.room_members
  for delete using (
    role <> 'owner'
    and exists (
      select 1 from public.rooms r
      where r.id = room_id and r.owner_id = auth.uid()
    )
  );

-- 3. Per-user checkable action items on session reports
create table if not exists public.session_action_checks (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_index int not null check (item_index >= 0),
  checked boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id, item_index)
);

alter table public.session_action_checks enable row level security;

create policy "action_checks_select_own" on public.session_action_checks
  for select using (user_id = auth.uid());

create policy "action_checks_insert_own" on public.session_action_checks
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.sessions s
      where s.id = session_id and public.is_room_member(s.room_id)
    )
  );

create policy "action_checks_update_own" on public.session_action_checks
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "action_checks_delete_own" on public.session_action_checks
  for delete using (user_id = auth.uid());

-- 4. Extend get_due_cards with optional room / session filters (single source of truth)
drop function if exists public.get_due_cards(int);
create or replace function public.get_due_cards(
  p_limit int default 20,
  p_room_id uuid default null,
  p_session_id uuid default null
)
returns table (
  card_id uuid,
  room_id uuid,
  topic text,
  front text,
  back text,
  ease real,
  interval_days int,
  repetitions int
)
language sql
stable
security invoker
set search_path = public
as $$
  select f.id, f.room_id, f.topic, f.front, f.back,
         coalesce(p.ease, 2.5::real), coalesce(p.interval_days, 0), coalesce(p.repetitions, 0)
  from public.flashcards f
  left join public.card_progress p on p.card_id = f.id and p.user_id = auth.uid()
  where (p.card_id is null or p.due_at <= now())
    and (p_room_id is null or f.room_id = p_room_id)
    and (p_session_id is null or f.session_id = p_session_id)
  order by coalesce(p.due_at, f.created_at)
  limit p_limit;
$$;
