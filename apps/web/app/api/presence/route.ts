import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  status: z.enum(['online', 'studying', 'away']),
  roomId: uuid.nullable().optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);

  await rateLimit(`presence:${user.id}`, 30, 60_000);

  const { error } = await supabase.from('user_presence').upsert(
    {
      user_id: user.id,
      status: body.status,
      room_id: body.roomId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
