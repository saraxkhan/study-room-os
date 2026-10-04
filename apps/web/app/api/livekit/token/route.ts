import { AccessToken } from 'livekit-server-sdk';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { serverEnv } from '@/lib/env.server';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  roomId: uuid,
});

export const POST = route(async (req) => {
  const { user, admin } = await requireMember((await parseJson(req, Body)).roomId);
  
  if (!serverEnv.LIVEKIT_API_KEY || !serverEnv.LIVEKIT_API_SECRET) {
    return NextResponse.json({ error: 'LiveKit is not configured' }, { status: 503 });
  }

  rateLimit(`livekit:${user.id}`, 5, 60_000);

  const { data: profile } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single();

  const at = new AccessToken(serverEnv.LIVEKIT_API_KEY, serverEnv.LIVEKIT_API_SECRET, {
    identity: user.id,
    name: profile?.display_name || 'Student',
    ttl: '2h',
  });

  const { roomId } = await parseJson(req, Body);

  at.addGrant({
    room: roomId,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
  });

  return NextResponse.json({ token: await at.toJwt() });
});
