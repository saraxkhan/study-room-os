import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  targetUserId: uuid.optional(),
  roomId: uuid.optional(),
  messageId: z.number().int().positive().optional(),
  reason: z.string().trim().min(3).max(1000),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);
  await rateLimit(`report_abuse:${user.id}`, 10, 60_000);

  const { data, error } = await supabase
    .from('user_reports')
    .insert({
      reporter_id: user.id,
      target_user_id: body.targetUserId ?? null,
      room_id: body.roomId ?? null,
      message_id: body.messageId ?? null,
      reason: body.reason,
    })
    .select('id, created_at')
    .single();
  if (error) throw error;

  return NextResponse.json(data, { status: 201 });
});
