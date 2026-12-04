import { NextResponse } from 'next/server';
import { route, unauthorized } from '@/lib/api';
import { serverEnv } from '@/lib/env.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { expandSessionOccurrences } from '@/lib/schedule/recurrence';
import { sendPushToUser } from '@/lib/push/sendPush';

export const dynamic = 'force-dynamic';

/**
 * Secret-protected scheduled reminder dispatcher (Vercel Cron / external cron).
 * Dispatches T-15m and T-0 reminders once per occurrence via `scheduled_reminder_logs`.
 */
export const GET = route(async (req) => {
  const secret = serverEnv.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  if (!secret || authHeader !== `Bearer ${secret}`) {
    throw unauthorized('Invalid cron secret');
  }

  const admin = createAdminClient();
  const now = Date.now();
  const lookAheadMs = now + 20 * 60_000;
  const lookBackMs = now - 5 * 60_000;

  const { data: schedules, error } = await admin.from('scheduled_sessions').select('*');
  if (error) throw error;

  let dispatched = 0;

  for (const sched of schedules ?? []) {
    const occurrences = expandSessionOccurrences(
      {
        startsAtIso: sched.starts_at,
        timezone: sched.timezone,
        recurrenceRule: sched.recurrence_rule,
      },
      lookBackMs,
      lookAheadMs,
      3,
    );

    if (occurrences.length === 0) continue;

    const [{ data: room }, { data: members }, { data: rsvps }] = await Promise.all([
      admin.from('rooms').select('name, slug').eq('id', sched.room_id).maybeSingle(),
      admin.from('room_members').select('user_id').eq('room_id', sched.room_id),
      admin.from('scheduled_session_rsvps').select('user_id, status').eq('scheduled_id', sched.id),
    ]);

    const declined = new Set(
      (rsvps ?? []).filter((r) => r.status === 'declined').map((r) => r.user_id),
    );
    const recipients = (members ?? []).map((m) => m.user_id).filter((uid) => !declined.has(uid));

    for (const occ of occurrences) {
      const deltaMs = occ.getTime() - now;
      const reminderKind: 't15' | 't0' | null =
        deltaMs <= 2 * 60_000 && deltaMs >= -5 * 60_000
          ? 't0'
          : deltaMs > 2 * 60_000 && deltaMs <= 16 * 60_000
            ? 't15'
            : null;
      if (!reminderKind) continue;

      const occIso = occ.toISOString();
      const { error: logErr } = await admin.from('scheduled_reminder_logs').insert({
        scheduled_id: sched.id,
        occurrence_at: occIso,
        reminder_kind: reminderKind,
      });

      if (logErr) {
        // Already dispatched for this occurrence & kind
        if (logErr.code === '23505') continue;
        throw logErr;
      }

      const title =
        reminderKind === 't15'
          ? `Starting in 15 min: ${sched.title}`
          : `Study session starting now: ${sched.title}`;
      const body = `Room: ${room?.name ?? 'Study Room'} — join whenever you're ready.`;

      for (const uid of recipients) {
        await admin.from('notifications').insert({
          user_id: uid,
          type: 'session_reminder',
          payload: {
            scheduledId: sched.id,
            roomId: sched.room_id,
            roomName: room?.name ?? 'Study Room',
            slug: room?.slug ?? '',
            title: sched.title,
            reminderKind,
            startsAt: occIso,
          },
        });

        await sendPushToUser(
          admin,
          uid,
          {
            title,
            body,
            url: `/room/${sched.room_id}`,
            tag: `sched:${sched.id}:${reminderKind}`,
          },
          { roomId: sched.room_id, category: 'reminder' },
        );
        dispatched++;
      }
    }
  }

  return NextResponse.json({ ok: true, dispatched });
});
