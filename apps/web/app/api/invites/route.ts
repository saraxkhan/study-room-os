import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, forbidden, parseJson, route, uuid } from '@/lib/api';
import { requireMember, requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rateLimit';
import { sendPushToUser } from '@/lib/push/sendPush';

const Body = z.object({
  friendId: uuid,
  roomId: uuid.optional(),
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const { friendId, roomId } = await parseJson(req, Body);
  if (friendId === user.id) throw badRequest('Cannot invite yourself');

  await rateLimit(`invite:${user.id}`, 20, 60_000);
  const admin = createAdminClient();

  const { data: blocked } = await admin.rpc('is_blocked', { u1: user.id, u2: friendId });
  if (blocked) throw forbidden('Cannot invite this user');

  let targetRoomId = roomId;
  let roomSlug = '';
  let roomName = '';

  if (targetRoomId) {
    await requireMember(targetRoomId);
    const { data: rm } = await admin
      .from('rooms')
      .select('id, slug, name')
      .eq('id', targetRoomId)
      .single();
    if (!rm) throw badRequest('Room not found');
    roomSlug = rm.slug;
    roomName = rm.name;
  } else {
    // Auto-create or reuse 1:1 duo room between accepted friends
    const { data: areFriends } = await admin.rpc('are_friends', { u1: user.id, u2: friendId });
    if (!areFriends) {
      throw forbidden('You can only start a 1:1 duo room with an accepted friend');
    }

    const pairKey = [user.id, friendId].sort().join(':');
    const { data: existingDuo } = await admin
      .from('rooms')
      .select('id, slug, name')
      .eq('duo_pair_key', pairKey)
      .maybeSingle();

    if (existingDuo) {
      targetRoomId = existingDuo.id;
      roomSlug = existingDuo.slug;
      roomName = existingDuo.name;
    } else {
      const [{ data: me }, { data: friend }] = await Promise.all([
        admin.from('profiles').select('display_name').eq('id', user.id).single(),
        admin.from('profiles').select('display_name').eq('id', friendId).single(),
      ]);
      const duoName = `${me?.display_name || 'You'} & ${friend?.display_name || 'Friend'}`.slice(
        0,
        80,
      );

      const { data: created, error } = await admin
        .from('rooms')
        .insert({
          name: duoName,
          owner_id: user.id,
          visibility: 'private',
          kind: 'duo',
          duo_pair_key: pairKey,
        })
        .select('id, slug, name')
        .single();
      if (error) throw error;

      targetRoomId = created.id;
      roomSlug = created.slug;
      roomName = created.name;
    }
  }

  // Record explicit invite so private/friends rooms allow join_room
  await admin.from('room_invites').upsert(
    {
      room_id: targetRoomId!,
      invited_user_id: friendId,
      invited_by: user.id,
    },
    { onConflict: 'room_id,invited_user_id' },
  );

  const { data: sender } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .maybeSingle();

  await admin.from('notifications').insert({
    user_id: friendId,
    type: 'room_invite',
    payload: {
      roomId: targetRoomId,
      roomName,
      slug: roomSlug,
      fromUserId: user.id,
      fromName: sender?.display_name ?? 'A friend',
    },
  });

  await sendPushToUser(
    admin,
    friendId,
    {
      title: 'Come study with me!',
      body: `${sender?.display_name ?? 'Your friend'} invited you to ${roomName}`,
      url: `/r/${roomSlug}`,
      tag: `invite:${targetRoomId}`,
    },
    { roomId: targetRoomId, category: 'invite' },
  );

  return NextResponse.json({ roomId: targetRoomId, slug: roomSlug, roomName }, { status: 201 });
});
