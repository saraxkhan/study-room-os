import { NextResponse } from 'next/server';
import { z } from 'zod';
import { forbidden, notFound, parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';

const Body = z.object({
  action: z.enum(['accept', 'decline', 'cancel']),
});

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success)
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const { user, supabase } = await requireUser();
  const { action } = await parseJson(req, Body);

  const { data: existing } = await supabase
    .from('friendships')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (!existing) throw notFound('Friend request not found');

  if (action === 'cancel') {
    if (existing.requester_id !== user.id) throw forbidden('Only the sender can cancel');
    const { error } = await supabase.from('friendships').delete().eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true, status: 'cancelled' });
  }

  if (existing.addressee_id !== user.id) {
    throw forbidden('Only the recipient can respond to this request');
  }

  if (action === 'decline') {
    const { error } = await supabase.from('friendships').delete().eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true, status: 'declined' });
  }

  const { data: updated, error } = await supabase
    .from('friendships')
    .update({ status: 'accepted', responded_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;

  const admin = createAdminClient();
  const { data: me } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .maybeSingle();

  await admin.from('notifications').insert({
    user_id: existing.requester_id,
    type: 'friend_accepted',
    payload: {
      fromUserId: user.id,
      fromName: me?.display_name ?? 'Your friend',
    },
  });

  return NextResponse.json(updated);
});
