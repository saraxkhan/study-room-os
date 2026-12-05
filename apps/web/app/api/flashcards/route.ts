import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route, uuid } from '@/lib/api';
import { requireMember, requireUser } from '@/lib/auth/requireMember';
import { isLeechCard } from '@/lib/srs/scheduler';

const CreateBody = z.object({
  roomId: uuid,
  topic: z.string().trim().max(100).nullable().optional(),
  front: z.string().trim().min(2).max(1000),
  back: z.string().trim().min(1).max(2000),
});

export const GET = route(async (req) => {
  const { searchParams } = new URL(req.url);
  const roomId = searchParams.get('roomId');
  if (!roomId || !uuid.safeParse(roomId).success) {
    throw badRequest('Valid roomId query parameter is required');
  }

  const { user, supabase } = await requireMember(roomId);
  const [{ data: cards, error }, { data: reviews }] = await Promise.all([
    supabase
      .from('flashcards')
      .select('*')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false }),
    supabase.from('card_reviews').select('card_id, grade').eq('user_id', user.id).lt('grade', 3),
  ]);
  if (error) throw error;

  const failCountByCard = new Map<string, number>();
  for (const r of reviews ?? []) {
    failCountByCard.set(r.card_id, (failCountByCard.get(r.card_id) ?? 0) + 1);
  }

  const enriched = (cards ?? []).map((c) => {
    const failCount = failCountByCard.get(c.id) ?? 0;
    return {
      ...c,
      failCount,
      isLeech: isLeechCard(failCount),
    };
  });

  return NextResponse.json({ cards: enriched });
});

export const POST = route(async (req) => {
  const { user } = await requireUser();
  const body = await parseJson(req, CreateBody);
  const { supabase } = await requireMember(body.roomId);

  const { data, error } = await supabase
    .from('flashcards')
    .insert({
      room_id: body.roomId,
      topic: body.topic ?? null,
      front: body.front,
      back: body.back,
      approved: true,
      created_by: user.id,
    })
    .select('*')
    .single();
  if (error) throw error;

  return NextResponse.json(data, { status: 201 });
});
