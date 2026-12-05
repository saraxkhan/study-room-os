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

-- ============================================================================
-- 7. Source: supabase/migrations/20261205000200_phase_c_social_layer.sql
-- ============================================================================

-- Phase C: Long-distance social layer (profiles, friends, presence, visibility, scheduling, chat, notifications, safety)

create extension if not exists citext;

-- ============ C.1 PROFILES EXTENSIONS ============
alter table public.profiles
  add column if not exists handle citext unique,
  add column if not exists timezone text not null default 'UTC',
  add column if not exists bio text check (char_length(bio) <= 280),
  add column if not exists study_tags text[] not null default '{}',
  add column if not exists pronouns text check (char_length(pronouns) <= 32),
  add column if not exists show_activity boolean not null default true,
  add column if not exists weekly_goal_minutes int not null default 300 check (weekly_goal_minutes between 30 and 10080),
  add column if not exists streak_freezes int not null default 0 check (streak_freezes between 0 and 2);

-- ============ C.2 FRIENDSHIPS & PRESENCE ============
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_pair_uq
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);

create table if not exists public.friend_links (
  token text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 20),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days')
);

create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null default 'online' check (status in ('online', 'studying', 'away')),
  room_id uuid references public.rooms(id) on delete set null,
  updated_at timestamptz not null default now()
);

create or replace function public.are_friends(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = u1 and addressee_id = u2) or (requester_id = u2 and addressee_id = u1))
  );
$$;

create or replace function public.is_blocked(u1 uuid, u2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where status = 'blocked'
      and ((requester_id = u1 and addressee_id = u2) or (requester_id = u2 and addressee_id = u1))
  );
$$;

-- Update profiles_select to support accepted friends and strictly exclude blocked users
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (
    id = auth.uid()
    or (
      not public.is_blocked(auth.uid(), id)
      and (
        public.are_friends(auth.uid(), id)
        or exists (
          select 1 from public.room_members a
          join public.room_members b on a.room_id = b.room_id
          where a.user_id = auth.uid() and b.user_id = profiles.id
        )
      )
    )
  );

alter table public.friendships enable row level security;
create policy "friendships_select_own" on public.friendships
  for select using (auth.uid() in (requester_id, addressee_id));
create policy "friendships_insert_requester" on public.friendships
  for insert with check (requester_id = auth.uid() and addressee_id <> auth.uid());
create policy "friendships_update_party" on public.friendships
  for update using (auth.uid() in (requester_id, addressee_id))
  with check (auth.uid() in (requester_id, addressee_id));
create policy "friendships_delete_party" on public.friendships
  for delete using (auth.uid() in (requester_id, addressee_id));

alter table public.friend_links enable row level security;
create policy "friend_links_own" on public.friend_links
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.user_presence enable row level security;
create policy "presence_select_friends" on public.user_presence
  for select using (
    user_id = auth.uid()
    or (
      not public.is_blocked(auth.uid(), user_id)
      and public.are_friends(auth.uid(), user_id)
      and exists (
        select 1 from public.profiles p
        where p.id = user_id and p.show_activity = true
      )
    )
  );
create policy "presence_upsert_own" on public.user_presence
  for insert with check (user_id = auth.uid());
create policy "presence_update_own" on public.user_presence
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ C.3 ROOM VISIBILITY, DUO ROOMS, INVITES, BANS ============
alter table public.rooms
  add column if not exists visibility text not null default 'private' check (visibility in ('private', 'friends', 'link')),
  add column if not exists kind text not null default 'group' check (kind in ('group', 'duo')),
  add column if not exists weekly_goal_minutes int not null default 300 check (weekly_goal_minutes between 30 and 10080),
  add column if not exists duo_pair_key text unique;

-- Preserve existing rooms as 'link' so legacy invite links stay valid
update public.rooms set visibility = 'link' where visibility = 'private';

create table if not exists public.room_invites (
  room_id uuid not null references public.rooms(id) on delete cascade,
  invited_user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, invited_user_id)
);

alter table public.room_invites enable row level security;
create policy "room_invites_select" on public.room_invites
  for select using (
    invited_user_id = auth.uid()
    or invited_by = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );
create policy "room_invites_insert" on public.room_invites
  for insert with check (
    invited_by = auth.uid()
    and public.is_room_member(room_id)
    and not public.is_blocked(auth.uid(), invited_user_id)
  );
create policy "room_invites_delete" on public.room_invites
  for delete using (
    invited_user_id = auth.uid()
    or invited_by = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

create table if not exists public.room_bans (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  banned_by uuid references public.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table public.room_bans enable row level security;
create policy "room_bans_select_owner" on public.room_bans
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );
create policy "room_bans_owner_manage" on public.room_bans
  for all using (
    exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

-- Update join_room to enforce visibility, bans, and blocks
create or replace function public.join_room(p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_room from public.rooms where slug = p_slug;
  if v_room.id is null then
    raise exception 'room not found';
  end if;

  if exists (select 1 from public.room_bans where room_id = v_room.id and user_id = v_uid) then
    raise exception 'banned from room';
  end if;

  if public.is_blocked(v_uid, v_room.owner_id) then
    raise exception 'blocked';
  end if;

  -- Existing members or room owner can always enter
  if v_room.owner_id = v_uid or exists (
    select 1 from public.room_members where room_id = v_room.id and user_id = v_uid
  ) then
    insert into public.room_members (room_id, user_id) values (v_room.id, v_uid)
      on conflict do nothing;
    return v_room.id;
  end if;

  if v_room.visibility = 'link' then
    null; -- allowed for any authenticated non-banned/non-blocked user with slug
  elsif v_room.visibility = 'friends' then
    if not (
      public.are_friends(v_uid, v_room.owner_id)
      or exists (
        select 1 from public.room_invites where room_id = v_room.id and invited_user_id = v_uid
      )
    ) then
      raise exception 'friends only room';
    end if;
  elsif v_room.visibility = 'private' then
    if not exists (
      select 1 from public.room_invites where room_id = v_room.id and invited_user_id = v_uid
    ) then
      raise exception 'invite required';
    end if;
  end if;

  insert into public.room_members (room_id, user_id) values (v_room.id, v_uid)
    on conflict do nothing;
  return v_room.id;
end $$;

-- Update resolve_room_slug so banned/blocked users cannot resolve room metadata
create or replace function public.resolve_room_slug(p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
begin
  select * into v_room from public.rooms where slug = p_slug;
  if v_room.id is null then return null; end if;
  if auth.uid() is not null then
    if exists (select 1 from public.room_bans where room_id = v_room.id and user_id = auth.uid()) then
      return null;
    end if;
    if public.is_blocked(auth.uid(), v_room.owner_id) then
      return null;
    end if;
  end if;
  return v_room.id;
end $$;

-- Accept friend-by-link token RPC
create or replace function public.accept_friend_link(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.friend_links%rowtype;
  v_uid uuid;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'not authenticated'; end if;

  select * into v_link from public.friend_links where token = p_token and expires_at > now();
  if v_link.token is null then raise exception 'invalid or expired friend link'; end if;
  if v_link.user_id = v_uid then return v_uid; end if;
  if public.is_blocked(v_uid, v_link.user_id) then raise exception 'blocked'; end if;

  insert into public.friendships (requester_id, addressee_id, status, responded_at)
  values (v_link.user_id, v_uid, 'accepted', now())
  on conflict ((least(requester_id, addressee_id)), (greatest(requester_id, addressee_id)))
  do update set status = 'accepted', responded_at = now()
  where public.friendships.status <> 'blocked';

  return v_link.user_id;
end $$;

revoke all on function public.accept_friend_link(text) from public, anon;
grant execute on function public.accept_friend_link(text) to authenticated;

-- ============ C.4 SCHEDULING ============
create table if not exists public.scheduled_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  starts_at timestamptz not null,
  duration_minutes int not null default 60 check (duration_minutes between 15 and 480),
  timezone text not null default 'UTC',
  recurrence_rule text,
  created_at timestamptz not null default now()
);
create index if not exists scheduled_sessions_room_idx on public.scheduled_sessions (room_id, starts_at);

create table if not exists public.scheduled_session_rsvps (
  scheduled_id uuid not null references public.scheduled_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('going', 'maybe', 'declined')),
  updated_at timestamptz not null default now(),
  primary key (scheduled_id, user_id)
);

create table if not exists public.scheduled_reminder_logs (
  scheduled_id uuid not null references public.scheduled_sessions(id) on delete cascade,
  occurrence_at timestamptz not null,
  reminder_kind text not null check (reminder_kind in ('t15', 't0')),
  sent_at timestamptz not null default now(),
  primary key (scheduled_id, occurrence_at, reminder_kind)
);

alter table public.scheduled_sessions enable row level security;
create policy "scheduled_select" on public.scheduled_sessions
  for select using (public.is_room_member(room_id));
create policy "scheduled_insert" on public.scheduled_sessions
  for insert with check (created_by = auth.uid() and public.is_room_member(room_id));
create policy "scheduled_update_creator" on public.scheduled_sessions
  for update using (
    created_by = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );
create policy "scheduled_delete_creator" on public.scheduled_sessions
  for delete using (
    created_by = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

alter table public.scheduled_session_rsvps enable row level security;
create policy "rsvps_select" on public.scheduled_session_rsvps
  for select using (
    exists (
      select 1 from public.scheduled_sessions s
      where s.id = scheduled_id and public.is_room_member(s.room_id)
    )
  );
create policy "rsvps_upsert_own" on public.scheduled_session_rsvps
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.scheduled_sessions s
      where s.id = scheduled_id and public.is_room_member(s.room_id)
    )
  );
create policy "rsvps_update_own" on public.scheduled_session_rsvps
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.scheduled_reminder_logs enable row level security; -- service role only

-- ============ C.5 ROOM CHAT ============
create table if not exists public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists room_messages_room_idx on public.room_messages (room_id, created_at desc);

alter table public.room_messages enable row level security;
create policy "messages_select_member" on public.room_messages
  for select using (public.is_room_member(room_id));
create policy "messages_insert_member" on public.room_messages
  for insert with check (user_id = auth.uid() and public.is_room_member(room_id));
create policy "messages_soft_delete" on public.room_messages
  for update using (
    user_id = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

-- ============ C.7 NOTIFICATIONS & WEB PUSH ============
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.notification_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  invites_enabled boolean not null default true,
  reminders_enabled boolean not null default true,
  friends_enabled boolean not null default true,
  quiet_start_hour smallint check (quiet_start_hour between 0 and 23),
  quiet_end_hour smallint check (quiet_end_hour between 0 and 23),
  muted_room_ids uuid[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
create policy "notifications_own" on public.notifications
  for select using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.notification_prefs enable row level security;
create policy "notification_prefs_own" on public.notification_prefs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.push_subscriptions enable row level security;
create policy "push_subs_own" on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============ C.8 TRUST & SAFETY ============
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid references public.profiles(id) on delete set null,
  room_id uuid references public.rooms(id) on delete set null,
  message_id bigint,
  reason text not null check (char_length(reason) between 3 and 1000),
  created_at timestamptz not null default now()
);

alter table public.user_reports enable row level security;
create policy "user_reports_insert_own" on public.user_reports
  for insert with check (reporter_id = auth.uid());
create policy "user_reports_select_own_or_owner" on public.user_reports
  for select using (
    reporter_id = auth.uid()
    or (room_id is not null and exists (
      select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid()
    ))
  );

-- ============ REALTIME PUBLICATION ============
alter publication supabase_realtime add table
  public.room_messages, public.notifications, public.user_presence, public.friendships;

-- ============ AVATARS STORAGE BUCKET ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

create policy "avatars_public_read" on storage.objects
  for select using (bucket_id = 'avatars');

create policy "avatars_user_upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_user_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_user_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 8. Source: supabase/migrations/20261205000300_phase_d_study_engine.sql
-- ============================================================================

-- Phase D: Study engine, SRS upgrades, card approval, quiz, study materials, AI cost guards, and full-text search

-- 1. Card approval workflow & deduplication support
alter table public.rooms
  add column if not exists require_card_approval boolean not null default true;

alter table public.flashcards
  add column if not exists approved boolean not null default true,
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

create policy "flashcards_insert_member" on public.flashcards
  for insert with check (public.is_room_member(room_id));

create policy "flashcards_update_member" on public.flashcards
  for update using (public.is_room_member(room_id))
  with check (public.is_room_member(room_id));

create policy "flashcards_delete_member" on public.flashcards
  for delete using (public.is_room_member(room_id));

-- Update get_due_cards to exclude unapproved cards
drop function if exists public.get_due_cards(int, uuid, uuid);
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
  where f.approved = true
    and (p.card_id is null or p.due_at <= now())
    and (p_room_id is null or f.room_id = p_room_id)
    and (p_session_id is null or f.session_id = p_session_id)
  order by coalesce(p.due_at, f.created_at)
  limit p_limit;
$$;

-- 2. Review history (analytics, leech detection, idempotent offline sync)
create table if not exists public.card_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  grade smallint not null check (grade between 0 and 5),
  reviewed_at timestamptz not null default now()
);
create index if not exists card_reviews_user_idx on public.card_reviews (user_id, reviewed_at desc);
create index if not exists card_reviews_card_idx on public.card_reviews (user_id, card_id);

alter table public.card_reviews enable row level security;
create policy "card_reviews_select_own" on public.card_reviews
  for select using (user_id = auth.uid());
create policy "card_reviews_insert_own" on public.card_reviews
  for insert with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.flashcards f
      where f.id = card_id and public.is_room_member(f.room_id)
    )
  );

-- 3. Room study materials (PDF / image metadata + storage bucket)
create table if not exists public.room_files (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 200),
  storage_path text not null unique,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);
create index if not exists room_files_room_idx on public.room_files (room_id, created_at desc);

alter table public.room_files enable row level security;
create policy "room_files_select_member" on public.room_files
  for select using (public.is_room_member(room_id));
create policy "room_files_insert_member" on public.room_files
  for insert with check (uploaded_by = auth.uid() and public.is_room_member(room_id));
create policy "room_files_delete_uploader_or_owner" on public.room_files
  for delete using (
    uploaded_by = auth.uid()
    or exists (select 1 from public.rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'room-files',
  'room-files',
  false,
  10485760,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

create policy "room_files_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'room-files'
    and public.is_room_member(((storage.foldername(name))[1])::uuid)
  );

create policy "room_files_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'room-files'
    and public.is_room_member(((storage.foldername(name))[1])::uuid)
  );

create policy "room_files_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'room-files'
    and public.is_room_member(((storage.foldername(name))[1])::uuid)
  );

-- 4. AI daily cost guard counters (service role managed)
create table if not exists public.ai_usage_daily (
  scope_key text not null, -- e.g. 'user:<uuid>' or 'room:<uuid>'
  day date not null default (now() at time zone 'utc')::date,
  calls_count int not null default 0,
  chars_count bigint not null default 0,
  primary key (scope_key, day)
);
alter table public.ai_usage_daily enable row level security; -- service role only

-- 5. Full-text search across notes snapshots, summaries, and flashcards
alter table public.sessions
  add column if not exists notes_snapshot text;

create index if not exists sessions_notes_fts_idx
  on public.sessions using gin (to_tsvector('english', coalesce(notes_snapshot, '')));

create index if not exists reports_summary_fts_idx
  on public.session_reports using gin (to_tsvector('english', coalesce(summary, '')));

create index if not exists flashcards_fts_idx
  on public.flashcards using gin (
    to_tsvector('english', coalesce(topic, '') || ' ' || front || ' ' || back)
  );

create or replace function public.search_study_content(p_query text, p_limit int default 20)
returns table (
  kind text,
  item_id uuid,
  room_id uuid,
  title text,
  snippet text,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (select websearch_to_tsquery('english', p_query) as tsq)
  select 'flashcard'::text as kind, f.id as item_id, f.room_id,
         coalesce(f.topic, 'Flashcard') as title,
         left(f.front || ' — ' || f.back, 220) as snippet,
         f.created_at
  from public.flashcards f, q
  where f.approved = true
    and to_tsvector('english', coalesce(f.topic, '') || ' ' || f.front || ' ' || f.back) @@ q.tsq
  union all
  select 'report'::text as kind, r.session_id as item_id, r.room_id,
         'Session Report'::text as title,
         left(coalesce(r.summary, ''), 220) as snippet,
         r.created_at
  from public.session_reports r, q
  where r.status = 'ready'
    and to_tsvector('english', coalesce(r.summary, '')) @@ q.tsq
  union all
  select 'notes'::text as kind, s.id as item_id, s.room_id,
         'Session Notes'::text as title,
         left(coalesce(s.notes_snapshot, ''), 220) as snippet,
         s.started_at as created_at
  from public.sessions s, q
  where s.notes_snapshot is not null
    and to_tsvector('english', s.notes_snapshot) @@ q.tsq
  order by created_at desc
  limit p_limit;
$$;

-- ============================================================================
-- 9. Source: supabase/migrations/20261205000400_phase_e_engagement.sql
-- ============================================================================

-- Phase E: Engagement, XP, achievements, opt-in friends leaderboard, themes/customization, onboarding & i18n

alter table public.profiles
  add column if not exists xp int not null default 0,
  add column if not exists leaderboard_opt_in boolean not null default false,
  add column if not exists theme_pref text not null default 'dark' check (theme_pref in ('dark', 'light', 'warm')),
  add column if not exists accent_pref text not null default 'indigo' check (accent_pref in ('indigo', 'emerald', 'amber', 'rose', 'cyan')),
  add column if not exists avatar_frame text not null default 'none' check (avatar_frame in ('none', 'aurora', 'gold', 'emerald')),
  add column if not exists locale text not null default 'en' check (locale in ('en', 'hi')),
  add column if not exists onboarding_completed boolean not null default false;

alter table public.rooms
  add column if not exists emoji text not null default '📚',
  add column if not exists banner_color text not null default '#6366f1';

create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

alter table public.user_achievements enable row level security;

create policy "user_achievements_select_self_or_visible_friend" on public.user_achievements
  for select using (
    user_id = auth.uid()
    or (
      public.are_friends(auth.uid(), user_id)
      and not public.is_blocked(auth.uid(), user_id)
      and exists (
        select 1 from public.profiles p where p.id = user_id and p.show_activity = true
      )
    )
  );

-- Friends-only opt-in weekly focus leaderboard (strictly excludes non-opted-in users & non-friends)
drop function if exists public.get_friends_weekly_leaderboard();
create or replace function public.get_friends_weekly_leaderboard()
returns table (
  user_id uuid,
  display_name text,
  handle citext,
  avatar_url text,
  color text,
  avatar_frame text,
  xp int,
  weekly_focus_seconds bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with caller as (
    select auth.uid() as uid
  ),
  caller_opted as (
    select 1
    from public.profiles p, caller c
    where p.id = c.uid and p.leaderboard_opt_in = true
  ),
  week_logs as (
    select
      f.user_id,
      coalesce(sum(f.focus_seconds), 0)::bigint as total_seconds
    from public.focus_logs f
    where f.day >= ((now() at time zone 'utc')::date - interval '6 days')::date
    group by f.user_id
  )
  select
    p.id as user_id,
    p.display_name,
    p.handle,
    p.avatar_url,
    p.color,
    p.avatar_frame,
    p.xp,
    coalesce(w.total_seconds, 0)::bigint as weekly_focus_seconds
  from public.profiles p
  cross join caller c
  left join week_logs w on w.user_id = p.id
  where exists (select 1 from caller_opted)
    and p.leaderboard_opt_in = true
    and not public.is_blocked(c.uid, p.id)
    and (
      p.id = c.uid
      or (public.are_friends(c.uid, p.id) and p.show_activity = true)
    )
  order by weekly_focus_seconds desc, p.xp desc, p.display_name asc;
$$;

grant execute on function public.get_friends_weekly_leaderboard() to authenticated;

-- ============================================================================
-- 10. Source: supabase/migrations/20261205000500_phase_g_indexes.sql
-- ============================================================================

-- Phase G: Hot-query index hardening (activity feed, heatmap, room deck queries)

create index if not exists activity_events_room_created_idx
  on public.activity_events (room_id, created_at desc);

create index if not exists focus_logs_user_day_idx
  on public.focus_logs (user_id, day desc);

create index if not exists flashcards_room_approved_created_idx
  on public.flashcards (room_id, approved, created_at desc);
