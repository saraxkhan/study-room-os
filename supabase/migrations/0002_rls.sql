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
