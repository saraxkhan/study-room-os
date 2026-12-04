import { NextResponse } from 'next/server';
import { badRequest, forbidden, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ roomId: string; userId: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { roomId, userId } = await params;
  if (!uuid.safeParse(userId).success) {
    throw badRequest('Invalid user id');
  }

  const { user, supabase, role } = await requireMember(roomId);
  if (role !== 'owner') {
    throw forbidden('Only the room owner can remove members');
  }
  if (userId === user.id) {
    throw badRequest('Owner cannot remove themselves from the room');
  }

  const { error } = await supabase
    .from('room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .neq('role', 'owner');

  if (error) throw error;

  return NextResponse.json({ ok: true });
});
