import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { aggregateRoomStats } from '@/lib/rooms/stats';
import { computeStreaks, qualifyingDays } from '@/lib/streaks';

type Ctx = { params: Promise<{ roomId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { user, admin } = await requireMember(roomId);

  const [
    { data: logs, error: logsErr },
    { count: sessionsCount, error: sessErr },
    { data: daily },
  ] = await Promise.all([
    admin.from('focus_logs').select('user_id, focus_seconds').eq('room_id', roomId),
    admin.from('sessions').select('id', { count: 'exact', head: true }).eq('room_id', roomId),
    admin.from('daily_focus').select('day, focus_seconds').eq('user_id', user.id),
  ]);

  if (logsErr) throw logsErr;
  if (sessErr) throw sessErr;

  const userIds = Array.from(new Set((logs ?? []).map((l) => l.user_id)));
  const names = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await admin
      .from('profiles')
      .select('id, display_name')
      .in('id', userIds);
    for (const p of profiles ?? []) {
      names.set(p.id, p.display_name);
    }
  }

  const summary = aggregateRoomStats(logs ?? [], sessionsCount ?? 0, names);
  const streakInfo = computeStreaks(qualifyingDays(daily ?? []));

  return NextResponse.json({
    ...summary,
    streak: streakInfo.current,
    longestStreak: streakInfo.longest,
  });
});
