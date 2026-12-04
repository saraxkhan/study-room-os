import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

const SubscribeBody = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const DeleteBody = z.object({
  endpoint: z.string().url(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, SubscribeBody);
  const userAgent = req.headers.get('user-agent') ?? null;

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: user.id,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      user_agent: userAgent,
    },
    { onConflict: 'endpoint' },
  );
  if (error) throw error;

  return NextResponse.json({ ok: true }, { status: 201 });
});

export const DELETE = route(async (req) => {
  const { user, supabase } = await requireUser();
  const { endpoint } = await parseJson(req, DeleteBody);

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', user.id)
    .eq('endpoint', endpoint);
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
