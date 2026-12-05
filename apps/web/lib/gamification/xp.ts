export const XP_PER_FOCUS_MINUTE = 2;
export const XP_PER_CARD_REVIEW = 3;
export const XP_FRIEND_SESSION_BONUS = 15;
export const XP_GOAL_MET_BONUS = 50;

export function calculateFocusXp(params: {
  focusSeconds: number;
  coStudyFriendsCount?: number;
  goalMet?: boolean;
}): number {
  const minutes = Math.max(0, Math.floor(params.focusSeconds / 60));
  if (minutes === 0) return 0;
  const base = minutes * XP_PER_FOCUS_MINUTE;
  const friendBonus = (params.coStudyFriendsCount ?? 0) > 0 ? XP_FRIEND_SESSION_BONUS : 0;
  const goalBonus = params.goalMet ? XP_GOAL_MET_BONUS : 0;
  return base + friendBonus + goalBonus;
}

export function calculateReviewXp(cardsCount = 1): number {
  return Math.max(0, cardsCount) * XP_PER_CARD_REVIEW;
}

/**
 * Calm monotonic level curve: each level N requires 100 * N additional XP.
 * Level 1 starts at 0 XP; Level 2 at 100 XP; Level 3 at 300 XP; etc.
 * XP never decays or gets deducted.
 */
export function levelForXp(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = safeXp;
  while (remaining >= level * 100) {
    remaining -= level * 100;
    level++;
  }
  const xpForNextLevel = level * 100;
  const progressPct = Math.min(100, Math.round((remaining / xpForNextLevel) * 100));
  return {
    level,
    xpIntoLevel: remaining,
    xpForNextLevel,
    progressPct,
  };
}
