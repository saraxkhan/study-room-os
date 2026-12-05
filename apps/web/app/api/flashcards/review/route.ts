import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, uuid } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { getScheduler } from '@/lib/srs/scheduler';
import { calculateReviewXp } from '@/lib/gamification/xp';
import { awardXpAndEvaluateAchievements } from '@/lib/gamification/achievements';
import type { Grade } from '@/lib/srs/sm2';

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
  reviewId: uuid.optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const { cardId, grade, reviewId } = await parseJson(req, Body);

  // Idempotent offline sync: if client sent a reviewId that was already logged, no-op cleanly.
  if (reviewId) {
    const { data: existingReview } = await supabase
      .from('card_reviews')
      .select('id')
      .eq('id', reviewId)
      .maybeSingle();

    if (existingReview) {
      const { data: currentProgress } = await supabase
        .from('card_progress')
        .select('*')
        .eq('user_id', user.id)
        .eq('card_id', cardId)
        .maybeSingle();
      return NextResponse.json({
        progress: currentProgress ?? null,
        previousProgress: currentProgress ?? null,
        deduplicated: true,
      });
    }
  }

  const { data: progress } = await supabase
    .from('card_progress')
    .select('ease, interval_days, repetitions, due_at, last_reviewed_at')
    .eq('user_id', user.id)
    .eq('card_id', cardId)
    .maybeSingle();

  const current = progress || { ease: 2.5, interval_days: 0, repetitions: 0 };
  const nextState = getScheduler('sm2').schedule(current, grade as Grade);
  const nowIso = new Date().toISOString();

  const { data: result, error } = await supabase
    .from('card_progress')
    .upsert({
      user_id: user.id,
      card_id: cardId,
      ease: nextState.ease,
      interval_days: nextState.interval_days,
      repetitions: nextState.repetitions,
      due_at: nextState.due_at,
      last_reviewed_at: nowIso,
    })
    .select()
    .single();

  if (error) throw error;

  // Record review history for analytics & leech detection
  await supabase.from('card_reviews').insert({
    ...(reviewId ? { id: reviewId } : {}),
    user_id: user.id,
    card_id: cardId,
    grade,
    reviewed_at: nowIso,
  });

  // Calm XP + idempotent achievements (non-blocking)
  try {
    const admin = createAdminClient();
    await awardXpAndEvaluateAchievements(admin, user.id, calculateReviewXp(1));
  } catch {
    // non-fatal
  }

  return NextResponse.json({ progress: result, previousProgress: progress ?? null });
});
