import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';

const Body = z.object({
  targetUserId: uuid,
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const { targetUserId } = await parseJson(req, Body);
  if (targetUserId === user.id) throw badRequest('Cannot block yourself');

  const admin = createAdminClient();

  // Remove any prior non-blocked row and insert blocked state
  await admin
    .from('friendships')
    .delete()
    .or(
      `and(requester_id.eq.${user.id},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${user.id})`,
    );

  const { data, error } = await admin
    .from('friendships')
    .insert({
      requester_id: user.id,
      addressee_id: targetUserId,
      status: 'blocked',
      responded_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error) throw error;

  // Clean up any pending room invites between the two users
  await admin
    .from('room_invites')
    .delete()
    .or(
      `and(invited_by.eq.${user.id},invited_user_id.eq.${targetUserId}),and(invited_by.eq.${targetUserId},invited_user_id.eq.${user.id})`,
    );

  return NextResponse.json(data);
});
