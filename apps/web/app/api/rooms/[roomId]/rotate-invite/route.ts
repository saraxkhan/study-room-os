import { NextResponse } from 'next/server';
import { forbidden, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ roomId: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase, role } = await requireMember(roomId);
  if (role !== 'owner') {
    throw forbidden('Only the room owner can rotate the invite link');
  }

  const { data: slug, error } = await supabase.rpc('rotate_room_slug', {
    p_room_id: roomId,
  });
  if (error) throw error;

  return NextResponse.json({ slug });
});
