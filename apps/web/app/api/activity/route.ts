import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

// Clients may only emit these; timer/session events come from the server.
const CLIENT_TYPES = ['joined', 'left', 'note_edited', 'board_edited', 'message'] as const;

const Body = z.object({
  roomId: uuid,
  type: z.enum(CLIENT_TYPES),
  sessionId: uuid.optional(),
  payload: z.record(z.union([z.string().max(500), z.number(), z.boolean()])).optional(),
});

export const POST = route(async (req) => {
  const body = await parseJson(req, Body);
  const { user, supabase } = await requireMember(body.roomId);

  // User-scoped insert: RLS checks user_id = auth.uid() and membership.
  const { error } = await supabase.from('activity_events').insert({
    room_id: body.roomId,
    session_id: body.sessionId ?? null,
    user_id: user.id,
    type: body.type,
    payload: body.payload ?? {},
  });
  if (error) throw error;
  return NextResponse.json({ ok: true });
});
