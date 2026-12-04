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
