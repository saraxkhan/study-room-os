import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

const Body = z.object({
  notificationId: uuid.optional(),
  all: z.boolean().optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);
  const nowIso = new Date().toISOString();

  if (body.all) {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('user_id', user.id)
      .is('read_at', null);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  }

  if (body.notificationId) {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('id', body.notificationId)
      .eq('user_id', user.id);
    if (error) throw error;
  }

  return NextResponse.json({ ok: true });
});
