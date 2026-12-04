import { NextResponse } from 'next/server';
import { badRequest, notFound, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateIcsContent } from '@/lib/schedule/recurrence';
import { publicEnv } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success) throw badRequest('Invalid schedule id');

  const admin = createAdminClient();
  const { data: sched } = await admin
    .from('scheduled_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!sched) throw notFound('Scheduled session not found');

  await requireMember(sched.room_id);

  const { data: room } = await admin
    .from('rooms')
    .select('name, slug')
    .eq('id', sched.room_id)
    .single();

  const ics = generateIcsContent({
    uid: sched.id,
    title: `${sched.title} (${room?.name ?? 'Study Room OS'})`,
    description: 'Scheduled study session on Study Room OS',
    startsAt: new Date(sched.starts_at),
    durationMinutes: sched.duration_minutes,
    recurrenceRule: sched.recurrence_rule,
    url: room?.slug
      ? `${publicEnv.NEXT_PUBLIC_APP_URL}/r/${room.slug}`
      : `${publicEnv.NEXT_PUBLIC_APP_URL}/room/${sched.room_id}`,
  });

  return new NextResponse(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="study-session-${sched.id.slice(0, 8)}.ics"`,
    },
  });
});
