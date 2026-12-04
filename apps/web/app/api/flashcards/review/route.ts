import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { sm2, type Grade } from '@/lib/srs/sm2';

const Body = z.object({
  cardId: uuid,
  grade: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const { cardId, grade } = await parseJson(req, Body);

  const { data: progress } = await supabase
    .from('card_progress')
    .select('ease, interval_days, repetitions, due_at, last_reviewed_at')
    .eq('user_id', user.id)
    .eq('card_id', cardId)
    .maybeSingle();

  const current = progress || { ease: 2.5, interval_days: 0, repetitions: 0 };
  const nextState = sm2(current, grade as Grade);

  const { data: result, error } = await supabase
    .from('card_progress')
    .upsert({
      user_id: user.id,
      card_id: cardId,
      ease: nextState.ease,
      interval_days: nextState.interval_days,
      repetitions: nextState.repetitions,
      due_at: nextState.due_at,
      last_reviewed_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;

  return NextResponse.json({ progress: result, previousProgress: progress ?? null });
});
