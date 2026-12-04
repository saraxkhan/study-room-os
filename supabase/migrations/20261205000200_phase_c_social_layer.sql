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
