import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, notFound, parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';

const Body = z.object({
  status: z.enum(['going', 'maybe', 'declined']),
});

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success) throw badRequest('Invalid schedule id');

  const admin = createAdminClient();
  const { data: sched } = await admin
    .from('scheduled_sessions')
    .select('id, room_id')
    .eq('id', id)
    .maybeSingle();
  if (!sched) throw notFound('Scheduled session not found');

  const { user, supabase } = await requireMember(sched.room_id);
  const { status } = await parseJson(req, Body);

  const { data, error } = await supabase
    .from('scheduled_session_rsvps')
    .upsert(
      {
        scheduled_id: id,
        user_id: user.id,
        status,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'scheduled_id,user_id' },
    )
    .select('*')
    .single();
  if (error) throw error;

  return NextResponse.json(data);
});
