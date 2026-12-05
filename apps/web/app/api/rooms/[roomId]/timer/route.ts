import { NextResponse } from 'next/server';
import { z } from 'zod';
import { notFound, parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { transition, type TimerRow } from '@/lib/timer/compute';
import { utcDay } from '@/lib/streaks';
import { calculateFocusXp } from '@/lib/gamification/xp';
import { awardXpAndEvaluateAchievements } from '@/lib/gamification/achievements';

const Body = z.object({
  action: z.enum(['start', 'pause', 'resume', 'skip', 'reset', 'advance']),
  expectedCycle: z.number().int().nonnegative().optional(),
  presentUserIds: z.array(uuid).max(100).optional(),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, admin } = await requireMember(roomId);
  const body = await parseJson(req, Body);

  const [{ data: room }, { data: current }] = await Promise.all([
    admin.from('rooms').select('focus_seconds, break_seconds').eq('id', roomId).maybeSingle(),
    admin.from('room_timers').select('*').eq('room_id', roomId).maybeSingle(),
  ]);
  if (!room || !current) throw notFound('Room not found');

  const now = Date.now();
  const result = transition(current, body.action, room, now, body.expectedCycle);
  if (result.kind === 'noop') {
    return NextResponse.json({ ...current, noop: result.reason });
  }

  const next: TimerRow = result.next;
  // Atomic compare-and-set on (cycle, status): if another client won the race,
  // zero rows match and we simply return the fresh row.
  const { data: updated, error } = await admin
    .from('room_timers')
    .update({ ...next, updated_at: new Date(now).toISOString() })
    .eq('room_id', roomId)
    .eq('cycle', current.cycle)
    .eq('status', current.status)
    .select('*')
    .maybeSingle();
  if (error) throw error;

  if (!updated) {
    const { data: fresh } = await admin
      .from('room_timers')
      .select('*')
      .eq('room_id', roomId)
      .single();
    return NextResponse.json({ ...fresh, noop: 'lost race' });
  }

  // Side effects only for the winner.
  const { data: activeSession } = await admin
    .from('sessions')
    .select('id')
    .eq('room_id', roomId)
    .is('ended_at', null)
    .maybeSingle();
  const sessionId = activeSession?.id ?? null;

  const sideEffects: PromiseLike<unknown>[] = [
    admin.from('activity_events').insert({
      room_id: roomId,
      session_id: sessionId,
      // `advance` is automatic; attribute it to nobody so the feed reads naturally.
      user_id: body.action === 'advance' ? null : user.id,
      type: result.activity,
      payload: { action: body.action, from: current.phase, to: next.phase, cycle: next.cycle },
    }),
  ];

  if (result.completedFocusSeconds > 0) {
    const candidates = Array.from(new Set([...(body.presentUserIds ?? []), user.id]));
    const { data: members } = await admin
      .from('room_members')
      .select('user_id')
      .eq('room_id', roomId)
      .in('user_id', candidates);
    const day = utcDay(now);
    const rows = (members ?? []).map((m) => ({
      user_id: m.user_id,
      room_id: roomId,
      session_id: sessionId,
      day,
      focus_seconds: result.completedFocusSeconds,
    }));
    if (rows.length > 0) {
      sideEffects.push(admin.from('focus_logs').insert(rows));
      const xpEarned = calculateFocusXp({
        focusSeconds: result.completedFocusSeconds,
        coStudyFriendsCount: Math.max(0, rows.length - 1),
      });
      for (const row of rows) {
        sideEffects.push(
          awardXpAndEvaluateAchievements(admin, row.user_id, xpEarned).catch(() => null),
        );
      }
    }
  }

  const results = await Promise.all(sideEffects);
  for (const r of results as { error?: { message: string } | null }[]) {
    if (r?.error) console.error('[timer] side effect failed', r.error.message);
  }

  return NextResponse.json(updated);
});
