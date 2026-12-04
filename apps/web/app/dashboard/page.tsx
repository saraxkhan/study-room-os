import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BookOpen, Clock, Flame, Trophy, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { UserHeatmap } from '@/components/dashboard/UserHeatmap';
import { JoinWithCodeForm } from '@/components/dashboard/JoinWithCodeForm';
import { computeStreaks, qualifyingDays } from '@/lib/streaks';
import { relativeTime } from '@/lib/utils';
import { CreateRoomDialog } from './CreateRoomDialog';

type RoomRow = {
  id: string;
  name: string;
  slug: string;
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

  const [{ data: rooms }, { data: focusData }, { data: dueCards }] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, name, slug, created_at, room_members!inner(role, joined_at)')
      .eq('room_members.user_id', user.id)
      .order('created_at', { ascending: false }) as unknown as Promise<{ data: RoomRow[] | null }>,
    supabase.from('daily_focus').select('day, focus_seconds').eq('user_id', user.id),
    supabase.rpc('get_due_cards', { p_limit: 50 }),
  ]);

  const roomList = rooms ?? [];
  const roomIds = roomList.map((r) => r.id);

  // Fetch member counts and latest session per room
  const memberCountByRoom = new Map<string, number>();
  const lastSessionByRoom = new Map<string, { started_at: string; ended_at: string | null }>();

  if (roomIds.length > 0) {
    const [{ data: allMembers }, { data: sessions }] = await Promise.all([
      supabase.from('room_members').select('room_id').in('room_id', roomIds),
      supabase
        .from('sessions')
        .select('room_id, started_at, ended_at')
        .in('room_id', roomIds)
        .order('started_at', { ascending: false }),
    ]);

    for (const m of allMembers ?? []) {
      memberCountByRoom.set(m.room_id, (memberCountByRoom.get(m.room_id) ?? 0) + 1);
    }
    for (const s of sessions ?? []) {
      if (!lastSessionByRoom.has(s.room_id)) {
        lastSessionByRoom.set(s.room_id, s);
      }
    }
  }

  const streakInfo = computeStreaks(qualifyingDays(focusData ?? []));
  const dueCount = Array.isArray(dueCards) ? dueCards.length : 0;

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <header className="border-border/50 bg-surface/70 border-b backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo href="/dashboard" />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/study">
              <Button variant="outline" size="sm" className="gap-1.5">
                <BookOpen className="size-4" />
                <span>Study Cards</span>
                {dueCount > 0 && <Badge tone="accent">{dueCount}</Badge>}
              </Button>
            </Link>
            <CreateRoomDialog />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-muted mt-1 text-sm">
              Jump back into a study room, join with an invite code, or review due flashcards.
            </p>
          </div>
          <JoinWithCodeForm />
        </div>

        {/* Streak & Quick Summary Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="panel flex items-center justify-between p-5">
            <div>
              <p className="label-mono">Current Streak</p>
              <p className="text-fg mt-1 font-mono text-2xl font-bold">
                {streakInfo.current} {streakInfo.current === 1 ? 'day' : 'days'}
              </p>
            </div>
            <div className="bg-accent-soft text-accent flex size-10 items-center justify-center rounded-lg">
              <Flame className="size-5" />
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
                    <div className="panel hover:border-accent/50 group flex h-full cursor-pointer flex-col justify-between p-5 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-fg group-hover:text-accent text-lg font-semibold transition-colors">
                          {room.name}
                        </h3>
                        {isLive ? (
                          <Badge tone="success" dot pulse>
                            Live
                          </Badge>
                        ) : (
                          <Badge tone="neutral">{room.room_members[0]?.role}</Badge>
                        )}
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
