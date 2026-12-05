import type { SupabaseClient } from '@supabase/supabase-js';
import { computeStreaksWithFreezes } from '@/lib/streaks';
import type { AvatarFrame, Database } from '@/lib/supabase/types';

export type AchievementDef = {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocksFrame?: AvatarFrame;
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_session',
    title: 'First Focus Block',
    description: 'Complete your first focus block with the synced timer.',
    icon: '⏱️',
  },
  {
    id: 'streak_7',
    title: '7-Day Rhythm',
    description: 'Reach a 7-day study streak.',
    icon: '🔥',
    unlocksFrame: 'aurora',
  },
  {
    id: 'co_study_3',
    title: 'Better Together',
    description: 'Connect with at least 3 study friends.',
    icon: '🤝',
    unlocksFrame: 'emerald',
  },
  {
    id: 'cards_mastered_100',
    title: 'Memory Architect',
    description: 'Master 100 flashcards (interval ≥ 7 days).',
    icon: '🧠',
    unlocksFrame: 'gold',
  },
  {
    id: 'focus_10h',
    title: 'Deep Worker',
    description: 'Accumulate 10 total hours of recorded focus.',
    icon: '🌙',
  },
  {
    id: 'goal_getter',
    title: 'Weekly Goal Met',
    description: 'Meet your weekly focus goal.',
    icon: '🎯',
  },
];

export function evaluateAchievementIds(stats: {
  focusBlocksCount: number;
  totalFocusSeconds: number;
  currentStreak: number;
  acceptedFriendsCount: number;
  masteredCardsCount: number;
  weeklyFocusMinutes: number;
  weeklyGoalMinutes: number;
}): string[] {
  const earned: string[] = [];
  if (stats.focusBlocksCount >= 1 || stats.totalFocusSeconds >= 60) {
    earned.push('first_session');
  }
  if (stats.currentStreak >= 7) {
    earned.push('streak_7');
  }
  if (stats.acceptedFriendsCount >= 3) {
    earned.push('co_study_3');
  }
  if (stats.masteredCardsCount >= 100) {
    earned.push('cards_mastered_100');
  }
  if (stats.totalFocusSeconds >= 36_000) {
    earned.push('focus_10h');
  }
  if (stats.weeklyGoalMinutes > 0 && stats.weeklyFocusMinutes >= stats.weeklyGoalMinutes) {
    earned.push('goal_getter');
  }
  return earned;
}

/**
 * Adds deltaXp safely (non-negative) and awards any newly qualified achievements
 * idempotently using ignoreDuplicates upsert.
 */
export async function awardXpAndEvaluateAchievements(
  admin: SupabaseClient<Database>,
  userId: string,
  deltaXp: number,
): Promise<{ xp: number; newlyAwarded: string[] }> {
  const safeDelta = Math.max(0, Math.floor(deltaXp));

  const [
    { data: profile },
    { data: dailyRows },
    { data: masteredRows },
    { data: friendsRows },
    { data: existingAchievements },
  ] = await Promise.all([
    admin
      .from('profiles')
      .select('xp, weekly_goal_minutes, streak_freezes')
      .eq('id', userId)
      .maybeSingle(),
    admin.from('daily_focus').select('day, focus_seconds').eq('user_id', userId),
    admin.from('card_progress').select('card_id').eq('user_id', userId).gte('interval_days', 7),
    admin
      .from('friendships')
      .select('id')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    admin.from('user_achievements').select('achievement_id').eq('user_id', userId),
  ]);

  const currentXp = profile?.xp ?? 0;
  const nextXp = currentXp + safeDelta;

  if (safeDelta > 0) {
    await admin.from('profiles').update({ xp: nextXp }).eq('id', userId);
  }

  const totalFocusSeconds = (dailyRows ?? []).reduce((s, r) => s + r.focus_seconds, 0);
  const weekCutoff = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const weeklyFocusMinutes = Math.round(
    (dailyRows ?? []).filter((r) => r.day >= weekCutoff).reduce((s, r) => s + r.focus_seconds, 0) /
      60,
  );

  const streaks = computeStreaksWithFreezes(
    (dailyRows ?? []).filter((d) => d.focus_seconds >= 60).map((d) => d.day),
    profile?.streak_freezes ?? 0,
  );

  const qualifiedIds = evaluateAchievementIds({
    focusBlocksCount: (dailyRows ?? []).length,
    totalFocusSeconds,
    currentStreak: streaks.current,
    acceptedFriendsCount: (friendsRows ?? []).length,
    masteredCardsCount: (masteredRows ?? []).length,
    weeklyFocusMinutes,
    weeklyGoalMinutes: profile?.weekly_goal_minutes ?? 300,
  });

  const existingSet = new Set((existingAchievements ?? []).map((a) => a.achievement_id));
  const newlyAwarded = qualifiedIds.filter((id) => !existingSet.has(id));

  if (newlyAwarded.length > 0) {
    await admin.from('user_achievements').upsert(
      newlyAwarded.map((achievement_id) => ({ user_id: userId, achievement_id })),
      { onConflict: 'user_id,achievement_id', ignoreDuplicates: true },
    );
  }

  return { xp: nextXp, newlyAwarded };
}
