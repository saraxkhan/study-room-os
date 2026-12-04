import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

const Body = z.object({
  cardId: uuid,
  previousProgress: z
    .object({
      ease: z.number(),
      interval_days: z.number().int().min(0),
      repetitions: z.number().int().min(0),
      due_at: z.string(),
      last_reviewed_at: z.string().nullable(),
    })
    .nullable(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const { cardId, previousProgress } = await parseJson(req, Body);

  if (!previousProgress) {
    const { error } = await supabase
      .from('card_progress')
      .delete()
      .eq('user_id', user.id)
      .eq('card_id', cardId);
    if (error) throw error;
    return NextResponse.json({ restored: true });
  }

  const { error } = await supabase.from('card_progress').upsert({
    user_id: user.id,
    card_id: cardId,
    ease: previousProgress.ease,
    interval_days: previousProgress.interval_days,
    repetitions: previousProgress.repetitions,
    due_at: previousProgress.due_at,
    last_reviewed_at: previousProgress.last_reviewed_at,
  });
  if (error) throw error;

  return NextResponse.json({ restored: true });
});
