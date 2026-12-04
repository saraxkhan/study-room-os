import { NextResponse } from 'next/server';
import { badRequest, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success) throw badRequest('Invalid friendship id');

  const { supabase } = await requireUser();
  const { error } = await supabase.from('friendships').delete().eq('id', id);
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
