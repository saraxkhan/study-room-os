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
