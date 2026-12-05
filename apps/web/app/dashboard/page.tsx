import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BarChart3, BookOpen, Calendar, Clock, Flame, Settings, Trophy, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { UserHeatmap } from '@/components/dashboard/UserHeatmap';
import { JoinWithCodeForm } from '@/components/dashboard/JoinWithCodeForm';
import { WeeklyGoalCard } from '@/components/dashboard/WeeklyGoalCard';
import { StudySearchBar } from '@/components/dashboard/StudySearchBar';
import { AchievementsCard } from '@/components/dashboard/AchievementsCard';
import { FriendsLeaderboardCard } from '@/components/dashboard/FriendsLeaderboardCard';
import { ConfettiBurst } from '@/components/ConfettiBurst';
import { OnboardingModal } from '@/components/onboarding/OnboardingModal';
import { FriendsPanel } from '@/components/social/FriendsPanel';
import { NotificationBell } from '@/components/social/NotificationBell';
import { PresenceHeartbeat } from '@/components/social/PresenceHeartbeat';
import { PushOptInBanner } from '@/components/social/PushOptInBanner';
import { computeStreaksWithFreezes, qualifyingDays } from '@/lib/streaks';
import { expandSessionOccurrences, formatTimeInZone } from '@/lib/schedule/recurrence';
import { relativeTime } from '@/lib/utils';
import { CreateRoomDialog } from './CreateRoomDialog';

type RoomRow = {
  id: string;
  name: string;
  slug: string;
  kind: 'group' | 'duo';
  visibility: 'private' | 'friends' | 'link';
  emoji: string;
  banner_color: string;
  created_at: string;
  room_members: { role: string; joined_at: string }[];
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    redirect('/login');
  }

  const weekAgoIso = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const weekAgoDay = weekAgoIso.slice(0, 10);

  const [
    { data: profile },
    { data: rooms },
    { data: focusData },
    { data: dueCards },
    reviewedWeekRes,
    { data: unlockedAchievements },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase
      .from('rooms')
      .select(
        'id, name, slug, kind, visibility, emoji, banner_color, created_at, room_members!inner(role, joined_at)',
      )
      .eq('room_members.user_id', user.id)
      .order('created_at', { ascending: false }) as unknown as Promise<{ data: RoomRow[] | null }>,
    supabase.from('daily_focus').select('day, focus_seconds').eq('user_id', user.id),
    supabase.rpc('get_due_cards', { p_limit: 50 }),
    supabase
      .from('card_progress')
      .select('card_id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('last_reviewed_at', weekAgoIso),
    supabase.from('user_achievements').select('achievement_id').eq('user_id', user.id),
  ]);

  const roomList = rooms ?? [];
  const roomIds = roomList.map((r) => r.id);
  const roomNameById = new Map(roomList.map((r) => [r.id, r.name]));

  const memberCountByRoom = new Map<string, number>();
  const lastSessionByRoom = new Map<string, { started_at: string; ended_at: string | null }>();
  let sessionsThisWeek = 0;
  let upcomingAgenda: Array<{
    id: string;
    roomId: string;
    roomName: string;
    title: string;
    nextIso: string;
  }> = [];

  if (roomIds.length > 0) {
    const [{ data: allMembers }, { data: sessions }, { data: schedules }] = await Promise.all([
      supabase.from('room_members').select('room_id').in('room_id', roomIds),
      supabase
        .from('sessions')
        .select('room_id, started_at, ended_at')
        .in('room_id', roomIds)
        .order('started_at', { ascending: false }),
      supabase.from('scheduled_sessions').select('*').in('room_id', roomIds),
    ]);

    for (const m of allMembers ?? []) {
      memberCountByRoom.set(m.room_id, (memberCountByRoom.get(m.room_id) ?? 0) + 1);
    }
    for (const s of sessions ?? []) {
      if (!lastSessionByRoom.has(s.room_id)) {
        lastSessionByRoom.set(s.room_id, s);
      }
      if (s.started_at >= weekAgoIso) sessionsThisWeek++;
    }

    const now = Date.now();
    const horizon = now + 14 * 86_400_000;
    upcomingAgenda = (schedules ?? [])
      .map((sc) => {
        const occs = expandSessionOccurrences(
          {
            startsAtIso: sc.starts_at,
            timezone: sc.timezone,
            recurrenceRule: sc.recurrence_rule,
          },
          now - 15 * 60_000,
          horizon,
          1,
        );
        if (occs.length === 0) return null;
        return {
          id: sc.id,
          roomId: sc.room_id,
          roomName: roomNameById.get(sc.room_id) ?? 'Room',
          title: sc.title,
          nextIso: occs[0]!.toISOString(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.nextIso.localeCompare(b.nextIso))
      .slice(0, 5);
  }

  const streakInfo = computeStreaksWithFreezes(
    qualifyingDays(focusData ?? []),
    profile?.streak_freezes ?? 0,
  );
  const dueCount = Array.isArray(dueCards) ? dueCards.length : 0;

  const weekFocusRows = (focusData ?? []).filter((d) => d.day >= weekAgoDay);
  const focusMinutesThisWeek = Math.round(
    weekFocusRows.reduce((sum, r) => sum + r.focus_seconds, 0) / 60,
  );
  const bestDayRow = weekFocusRows.sort((a, b) => b.focus_seconds - a.focus_seconds)[0];
  const userTz = profile?.timezone || 'UTC';

  const goalMet = focusMinutesThisWeek >= (profile?.weekly_goal_minutes ?? 300);

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <ConfettiBurst active={goalMet} />
      <OnboardingModal
        initialOpen={Boolean(profile && !profile.onboarding_completed && roomList.length === 0)}
        initialName={profile?.display_name ?? 'Student'}
        initialTimezone={userTz}
      />
      <PresenceHeartbeat status="online" />
      <header className="border-border/50 bg-surface/70 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo href="/dashboard" />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/analytics">
              <Button variant="outline" size="sm" className="gap-1.5">
                <BarChart3 className="size-4" />
                <span className="hidden sm:inline">Analytics</span>
              </Button>
            </Link>
            <Link href="/study">
              <Button variant="outline" size="sm" className="gap-1.5">
                <BookOpen className="size-4" />
                <span className="hidden sm:inline">Study Cards</span>
                {dueCount > 0 && <Badge tone="accent">{dueCount}</Badge>}
              </Button>
            </Link>
            <CreateRoomDialog />
            <NotificationBell userId={user.id} />
            <Link href="/settings">
              <Button variant="ghost" size="icon-sm" aria-label="Profile and settings">
                <Settings className="size-4" />
              </Button>
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Welcome{profile?.display_name ? `, ${profile.display_name}` : ''}
            </h1>
            <p className="text-muted mt-1 text-sm">
              Jump into a room, check when friends are studying, or review your flashcards.
            </p>
          </div>
          <JoinWithCodeForm />
        </div>

        <PushOptInBanner hasRooms={roomList.length > 0} />

        <StudySearchBar />

        {/* Weekly Goal & Recap */}
        <WeeklyGoalCard
          focusMinutesThisWeek={focusMinutesThisWeek}
          goalMinutes={profile?.weekly_goal_minutes ?? 300}
          sessionsThisWeek={sessionsThisWeek}
          cardsReviewedThisWeek={reviewedWeekRes.count ?? 0}
          bestDayLabel={
            bestDayRow ? `${bestDayRow.day} (${Math.round(bestDayRow.focus_seconds / 60)}m)` : null
          }
        />

        {/* Streak & Quick Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="panel flex items-center justify-between p-5">
            <div>
              <p className="label-mono">Current Streak</p>
              <p className="text-fg mt-1 font-mono text-2xl font-bold">
                {streakInfo.current} {streakInfo.current === 1 ? 'day' : 'days'}
              </p>
              <p className="text-muted text-[11px]">
                {profile?.streak_freezes ?? 0} streak freeze(s) banked
              </p>
            </div>
            <div className="bg-accent-soft text-accent flex size-10 items-center justify-center rounded-lg">
              <Flame className={streakInfo.current > 0 ? 'size-5 animate-pulse' : 'size-5'} />
            </div>
          </div>

          <div className="panel flex items-center justify-between p-5">
            <div>
              <p className="label-mono">Longest Streak</p>
              <p className="text-fg mt-1 font-mono text-2xl font-bold">
                {streakInfo.longest} {streakInfo.longest === 1 ? 'day' : 'days'}
              </p>
            </div>
            <div className="bg-cyan-soft text-cyan flex size-10 items-center justify-center rounded-lg">
              <Trophy className="size-5" />
            </div>
          </div>

          <Link
            href="/study"
            className="panel hover:border-accent/50 flex items-center justify-between p-5 transition-colors"
          >
            <div>
              <p className="label-mono">Due Flashcards</p>
              <p className="text-fg mt-1 font-mono text-2xl font-bold">{dueCount}</p>
            </div>
            <div className="bg-break-soft text-break flex size-10 items-center justify-center rounded-lg">
              <BookOpen className="size-5" />
            </div>
          </Link>
        </section>

        <UserHeatmap focusData={focusData ?? []} />

        {/* XP, Achievements & Opt-In Friends Leaderboard */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <AchievementsCard
              xp={profile?.xp ?? 0}
              unlockedIds={(unlockedAchievements ?? []).map((a) => a.achievement_id)}
            />
          </div>
          <FriendsLeaderboardCard initialOptedIn={Boolean(profile?.leaderboard_opt_in)} />
        </section>

        {/* Friends + Upcoming Agenda */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <FriendsPanel userId={user.id} />
          </div>

          <div className="panel space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Calendar className="text-accent size-4" />
              <h2 className="text-base font-semibold">Upcoming Sessions</h2>
            </div>
            {upcomingAgenda.length === 0 ? (
              <p className="text-muted text-xs">
                No scheduled sessions yet. Open any room and click the calendar icon to schedule one
                across time zones.
              </p>
            ) : (
              <div className="space-y-2.5">
                {upcomingAgenda.map((item) => (
                  <Link
                    key={item.id}
                    href={`/room/${item.roomId}`}
                    className="border-border/60 bg-surface-2 hover:border-accent/40 block rounded-lg border p-3 text-xs transition-colors"
                  >
                    <p className="text-fg font-semibold">{item.title}</p>
                    <p className="text-muted mt-0.5">{item.roomName}</p>
                    <p className="text-cyan mt-1 font-mono text-[11px]">
                      {formatTimeInZone(item.nextIso, userTz)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your Rooms ({roomList.length})</h2>
          </div>

          {roomList.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {roomList.map((room) => {
                const count = memberCountByRoom.get(room.id) ?? 1;
                const lastSess = lastSessionByRoom.get(room.id);
                const isLive = Boolean(lastSess && lastSess.ended_at === null);

                return (
                  <Link key={room.id} href={`/room/${room.id}`}>
                    <div
                      className="panel hover:border-accent/50 group flex h-full cursor-pointer flex-col justify-between overflow-hidden border-t-2 p-5 transition-colors"
                      style={{ borderTopColor: room.banner_color || '#6366f1' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-fg group-hover:text-accent flex items-center gap-2 text-lg font-semibold transition-colors">
                          <span aria-hidden="true">{room.emoji || '📚'}</span>
                          <span>{room.name}</span>
                        </h3>
                        <div className="flex gap-1">
                          {room.kind === 'duo' && <Badge tone="cyan">Duo</Badge>}
                          {isLive ? (
                            <Badge tone="success" dot pulse>
                              Live
                            </Badge>
                          ) : (
                            <Badge tone="neutral">{room.room_members[0]?.role}</Badge>
                          )}
                        </div>
                      </div>

                      <div className="border-border/50 text-muted mt-5 flex items-center justify-between border-t pt-3 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="size-3.5" /> {count}{' '}
                          {count === 1 ? 'member' : 'members'}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-3.5" />
                          {lastSess ? relativeTime(lastSess.started_at) : 'No sessions yet'}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No study rooms yet"
              description="Create your first study room or paste a friend's invite code above to get started."
              action={<CreateRoomDialog />}
            />
          )}
        </section>
      </main>
    </div>
  );
}
