import { describe, expect, it, vi } from 'vitest';
import {
  calculateFocusXp,
  calculateReviewXp,
  levelForXp,
  XP_FRIEND_SESSION_BONUS,
  XP_GOAL_MET_BONUS,
  XP_PER_CARD_REVIEW,
  XP_PER_FOCUS_MINUTE,
} from '@/lib/gamification/xp';
import {
  awardXpAndEvaluateAchievements,
  evaluateAchievementIds,
} from '@/lib/gamification/achievements';
import { translate } from '@/lib/i18n/messages';

describe('Phase E — XP & calm level calculations', () => {
  it('computes focus XP with optional co-study and goal bonuses', () => {
    expect(calculateFocusXp({ focusSeconds: 59 })).toBe(0);
    expect(calculateFocusXp({ focusSeconds: 1500 })).toBe(25 * XP_PER_FOCUS_MINUTE);
    expect(calculateFocusXp({ focusSeconds: 1500, coStudyFriendsCount: 2, goalMet: true })).toBe(
      25 * XP_PER_FOCUS_MINUTE + XP_FRIEND_SESSION_BONUS + XP_GOAL_MET_BONUS,
    );
    expect(calculateReviewXp(4)).toBe(4 * XP_PER_CARD_REVIEW);
  });

  it('progresses levels monotonically without decay', () => {
    expect(levelForXp(0)).toEqual({
      level: 1,
      xpIntoLevel: 0,
      xpForNextLevel: 100,
      progressPct: 0,
    });
    expect(levelForXp(100)).toEqual({
      level: 2,
      xpIntoLevel: 0,
      xpForNextLevel: 200,
      progressPct: 0,
    });
    expect(levelForXp(250).level).toBe(2);
    expect(levelForXp(300).level).toBe(3);
    expect(levelForXp(-50).level).toBe(1);
  });
});

describe('Phase E — Idempotent achievement evaluation', () => {
  it('evaluates earned achievement IDs deterministically', () => {
    const ids = evaluateAchievementIds({
      focusBlocksCount: 1,
      totalFocusSeconds: 36_500,
      currentStreak: 7,
      acceptedFriendsCount: 3,
      masteredCardsCount: 105,
      weeklyFocusMinutes: 300,
      weeklyGoalMinutes: 300,
    });

    expect(ids).toEqual([
      'first_session',
      'streak_7',
      'co_study_3',
      'cards_mastered_100',
      'focus_10h',
      'goal_getter',
    ]);
  });

  it('skips duplicate inserts when achievements are already unlocked', async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const updateEqMock = vi.fn().mockResolvedValue({ error: null });
    const fakeAdmin = {
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { xp: 120, weekly_goal_minutes: 300, streak_freezes: 1 },
                  error: null,
                }),
              }),
            }),
            update: () => ({ eq: updateEqMock }),
          };
        }
        if (table === 'daily_focus') {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ day: new Date().toISOString().slice(0, 10), focus_seconds: 1500 }],
                error: null,
              }),
            }),
          };
        }
        if (table === 'card_progress') {
          return {
            select: () => ({
              eq: () => ({
                gte: async () => ({ data: [], error: null }),
              }),
            }),
          };
        }
        if (table === 'friendships') {
          return {
            select: () => ({
              eq: () => ({
                or: async () => ({ data: [], error: null }),
              }),
            }),
          };
        }
        if (table === 'user_achievements') {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ achievement_id: 'first_session' }],
                error: null,
              }),
            }),
            upsert: upsertMock,
          };
        }
        return {};
      },
    };

    const res = await awardXpAndEvaluateAchievements(fakeAdmin as never, 'user-1', 50);
    expect(res.xp).toBe(170);
    expect(res.newlyAwarded).toEqual([]);
    expect(upsertMock).not.toHaveBeenCalled();
  });
});

describe('Phase E — i18n dictionary coverage', () => {
  it('translates keys cleanly between English and Hindi', () => {
    expect(translate('en', 'ambient.rain')).toBe('Rain');
    expect(translate('hi', 'ambient.rain')).toBe('बारिश');
    expect(translate('hi', 'missing.key', 'Fallback')).toBe('Fallback');
  });
});
