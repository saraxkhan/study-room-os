import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

const Body = z.object({
  transcription: z.boolean(),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, admin } = await requireMember(roomId);
  const { transcription } = await parseJson(req, Body);

  // Check room policy if transcription is requested.
  if (transcription) {
    const { data: room } = await admin
      .from('rooms')
      .select('transcription_allowed')
      .eq('id', roomId)
      .single();
    if (!room?.transcription_allowed) {
      return NextResponse.json(
        { error: 'Transcription is not allowed in this room' },
        { status: 403 },
      );
    }
  }

  // Active session check via unique index in DB (one_active_session_per_room).
  const { data: session, error } = await admin
    .from('sessions')
    .insert({
      room_id: roomId,
      started_by: user.id,
      transcription_on: transcription,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'A session is already active in this room' },
        { status: 400 },
      );
    }
    throw error;
  }

  await admin.from('activity_events').insert({
    room_id: roomId,
    session_id: session.id,
    user_id: user.id,
    type: 'session_started',
    payload: { transcription },
  });

  return NextResponse.json(session, { status: 201 });
});
