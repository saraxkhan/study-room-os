import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, forbidden, parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';

const Body = z.object({
  userId: uuid,
  reason: z.string().trim().max(500).optional(),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, supabase, admin, role } = await requireMember(roomId);
  if (role !== 'owner') throw forbidden('Only the room owner can ban members');

  const { userId, reason } = await parseJson(req, Body);
  if (userId === user.id) throw badRequest('Owner cannot ban themselves');

  const { error: banErr } = await supabase.from('room_bans').upsert(
    {
      room_id: roomId,
      user_id: userId,
      banned_by: user.id,
      reason: reason ?? null,
    },
    { onConflict: 'room_id,user_id' },
  );
  if (banErr) throw banErr;

  await admin
    .from('room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .neq('role', 'owner');

  return NextResponse.json({ ok: true });
});
