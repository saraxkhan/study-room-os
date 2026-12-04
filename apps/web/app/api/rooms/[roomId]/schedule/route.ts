import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { isValidTimezone } from '@/lib/safety/moderation';
import { expandSessionOccurrences, parseWeeklyRRule } from '@/lib/schedule/recurrence';

const CreateBody = z.object({
  title: z.string().trim().min(1).max(120),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(480).default(60),
  timezone: z.string().trim().min(1).max(64).default('UTC'),
  recurrenceRule: z.string().trim().max(120).nullable().optional(),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase, admin } = await requireMember(roomId);

  const [{ data: sessions, error }, { data: members }] = await Promise.all([
    supabase
      .from('scheduled_sessions')
      .select('*')
      .eq('room_id', roomId)
      .order('starts_at', { ascending: true }),
    admin
      .from('room_members')
      .select('user_id, profiles(id, display_name, timezone)')
      .eq('room_id', roomId),
  ]);
  if (error) throw error;

  const schedIds = (sessions ?? []).map((s) => s.id);
  const { data: rsvps } =
    schedIds.length > 0
      ? await supabase.from('scheduled_session_rsvps').select('*').in('scheduled_id', schedIds)
      : { data: [] };

  const now = Date.now();
  const horizon = now + 30 * 86_400_000;

  const enriched = (sessions ?? []).map((s) => {
    const occurrences = expandSessionOccurrences(
      {
        startsAtIso: s.starts_at,
        timezone: s.timezone,
        recurrenceRule: s.recurrence_rule,
      },
      now - s.duration_minutes * 60_000,
      horizon,
      10,
    ).map((d) => d.toISOString());

    return {
      ...s,
      occurrences,
      rsvps: (rsvps ?? []).filter((r) => r.scheduled_id === s.id),
    };
  });

  return NextResponse.json({
    sessions: enriched,
    memberTimezones: (members ?? []).map((m) => ({
      user_id: m.user_id,
      display_name:
        (m.profiles as unknown as { display_name?: string } | null)?.display_name ?? 'Student',
      timezone: (m.profiles as unknown as { timezone?: string } | null)?.timezone ?? 'UTC',
    })),
  });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, supabase } = await requireMember(roomId);
  const body = await parseJson(req, CreateBody);

  if (!isValidTimezone(body.timezone)) {
    throw badRequest('Invalid timezone');
  }
  if (body.recurrenceRule && !parseWeeklyRRule(body.recurrenceRule)) {
    throw badRequest('Invalid weekly recurrence rule (expected FREQ=WEEKLY;BYDAY=...)');
  }

  const { data: created, error } = await supabase
    .from('scheduled_sessions')
    .insert({
      room_id: roomId,
      created_by: user.id,
      title: body.title,
      starts_at: body.startsAt,
      duration_minutes: body.durationMinutes,
      timezone: body.timezone,
      recurrence_rule: body.recurrenceRule ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;

  // Creator automatically RSVPs going
  await supabase.from('scheduled_session_rsvps').upsert({
    scheduled_id: created.id,
    user_id: user.id,
    status: 'going',
  });

  return NextResponse.json(created, { status: 201 });
});
