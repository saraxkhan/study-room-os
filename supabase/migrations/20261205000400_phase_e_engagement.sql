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
