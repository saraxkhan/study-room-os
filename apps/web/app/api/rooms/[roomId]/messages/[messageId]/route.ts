import { NextResponse } from 'next/server';
import { badRequest, forbidden, notFound, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ roomId: string; messageId: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { roomId, messageId } = await params;
  const idNum = Number.parseInt(messageId, 10);
  if (!Number.isFinite(idNum) || idNum <= 0) throw badRequest('Invalid message id');

  const { user, supabase, role } = await requireMember(roomId);
  const { data: existing } = await supabase
    .from('room_messages')
    .select('id, user_id')
    .eq('id', idNum)
    .eq('room_id', roomId)
    .maybeSingle();

  if (!existing) throw notFound('Message not found');
  if (existing.user_id !== user.id && role !== 'owner') {
    throw forbidden('Only the author or room owner can delete this message');
  }

  const { error } = await supabase
    .from('room_messages')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', idNum)
    .eq('room_id', roomId);
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
