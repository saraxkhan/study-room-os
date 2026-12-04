import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  body: z.string().trim().min(1).max(2000),
});

type Ctx = { params: Promise<{ roomId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { roomId } = await params;
  const { supabase, admin } = await requireMember(roomId);

  const { data: messages, error } = await supabase
    .from('room_messages')
    .select('*')
    .eq('room_id', roomId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw error;

  const userIds = Array.from(new Set((messages ?? []).map((m) => m.user_id)));
  const profiles: Record<string, { display_name: string; color: string }> = {};
  if (userIds.length > 0) {
    const { data: rows } = await admin
      .from('profiles')
      .select('id, display_name, color')
      .in('id', userIds);
    for (const p of rows ?? []) {
      profiles[p.id] = { display_name: p.display_name, color: p.color };
    }
  }

  return NextResponse.json({ messages: messages ?? [], profiles });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, supabase } = await requireMember(roomId);
  const { body } = await parseJson(req, Body);

  await rateLimit(`chat:${user.id}:${roomId}`, 20, 60_000);

  const { data: message, error } = await supabase
    .from('room_messages')
    .insert({
      room_id: roomId,
      user_id: user.id,
      body,
    })
    .select('*')
    .single();
  if (error) throw error;

  return NextResponse.json(message, { status: 201 });
});
