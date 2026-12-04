import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, notFound, parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rateLimit';
import { sendPushToUser } from '@/lib/push/sendPush';

const Body = z.object({
  targetUserId: uuid.optional(),
  handle: z.string().trim().min(2).max(32).optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);
  await rateLimit(`friend_req:${user.id}`, 15, 60_000);

  const admin = createAdminClient();
  let targetId = body.targetUserId;
  if (!targetId && body.handle) {
    const clean = body.handle.replace(/^@+/, '').toLowerCase();
    const { data: match } = await admin
      .from('profiles')
      .select('id')
      .ilike('handle', clean)
      .maybeSingle();
    if (!match) throw notFound('No user found with that handle');
    targetId = match.id;
  }

  if (!targetId) throw badRequest('Provide targetUserId or handle');
  if (targetId === user.id) throw badRequest('You cannot add yourself');

  const { data: blocked } = await admin.rpc('is_blocked', { u1: user.id, u2: targetId });
  if (blocked) {
    return NextResponse.json({ error: 'Cannot send request to this user' }, { status: 403 });
  }

  const { data: created, error } = await supabase
    .from('friendships')
    .insert({
      requester_id: user.id,
      addressee_id: targetId,
      status: 'pending',
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Friendship or request already exists' }, { status: 409 });
    }
    throw error;
  }

  const { data: senderProfile } = await admin
    .from('profiles')
    .select('display_name, handle')
    .eq('id', user.id)
    .maybeSingle();

  await admin.from('notifications').insert({
    user_id: targetId,
    type: 'friend_request',
    payload: {
      friendshipId: created.id,
      fromUserId: user.id,
      fromName: senderProfile?.display_name ?? 'A student',
      fromHandle: senderProfile?.handle ?? null,
    },
  });

  await sendPushToUser(
    admin,
    targetId,
    {
      title: 'New friend request',
      body: `${senderProfile?.display_name ?? 'Someone'} wants to study with you`,
      url: '/dashboard',
    },
    { category: 'friend' },
  );

  return NextResponse.json(created, { status: 201 });
});
