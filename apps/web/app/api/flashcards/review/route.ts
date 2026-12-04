import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, unauthorized } from '@/lib/api';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { publicEnv } from '@/lib/env';
import { sm2, type Grade } from '@/lib/srs/sm2';

const Body = z.object({
  cardId: z.string().uuid(),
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
  const cookieStore = await cookies();
  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw unauthorized();

  const { cardId, grade } = await parseJson(req, Body);

  // Get current progress or default
  const { data: progress } = await supabase
    .from('card_progress')
    .select('ease, interval_days, repetitions')
    .eq('user_id', user.id)
    .eq('card_id', cardId)
    .maybeSingle();

  const current = progress || { ease: 2.5, interval_days: 0, repetitions: 0 };
  const nextState = sm2(current, grade as Grade);

  // Upsert progress.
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

  return NextResponse.json(result);
});
