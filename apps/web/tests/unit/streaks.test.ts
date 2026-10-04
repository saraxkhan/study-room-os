import { describe, expect, it } from 'vitest';
import { buildHeatmap, computeStreaks, heatLevel, qualifyingDays } from '@/lib/streaks';

const NOW = Date.parse('2026-03-10T15:00:00Z'); // a Tuesday

describe('computeStreaks', () => {
  it('empty → zeros', () => {
    expect(computeStreaks([], NOW)).toEqual({ current: 0, longest: 0 });
  });

  it('counts a streak that includes today', () => {
    expect(computeStreaks(['2026-03-08', '2026-03-09', '2026-03-10'], NOW)).toEqual({
      current: 3,
      longest: 3,
    });
  });

  it('streak survives when today has no focus yet but yesterday does', () => {
    expect(computeStreaks(['2026-03-08', '2026-03-09'], NOW).current).toBe(2);
  });

  it('streak is broken after a missed day', () => {
    expect(computeStreaks(['2026-03-07', '2026-03-08'], NOW).current).toBe(0);
  });

  it('tracks the longest historical run independently', () => {
    const days = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-03-10'];
    expect(computeStreaks(days, NOW)).toEqual({ current: 1, longest: 4 });
  });

  it('handles unsorted and duplicate input', () => {
    expect(computeStreaks(['2026-03-10', '2026-03-09', '2026-03-10'], NOW)).toEqual({
      current: 2,
      longest: 2,
    });
  });

  it('crosses month boundaries', () => {
    const now = Date.parse('2026-03-01T01:00:00Z');
    expect(computeStreaks(['2026-02-27', '2026-02-28', '2026-03-01'], now).current).toBe(3);
  });
});

describe('qualifyingDays + heatmap', () => {
  it('filters by the 10 minute threshold', () => {
    expect(
      qualifyingDays([
        { day: '2026-03-01', focus_seconds: 599 },
        { day: '2026-03-02', focus_seconds: 600 },
      ]),
    ).toEqual(['2026-03-02']);
  });

  it('builds a 26×7 grid ending this week', () => {
    const grid = buildHeatmap([{ day: '2026-03-10', focus_seconds: 3000 }], 26, NOW);
    expect(grid).toHaveLength(26);
    expect(grid.every((c) => c.length === 7)).toBe(true);
    const last = grid[25]!;
    expect(last[2]).toMatchObject({ day: '2026-03-10', seconds: 3000, future: false });
    expect(last[6]!.future).toBe(true);
    expect(grid[0]![0]!.day).toBe('2025-09-14'); // Sunday, 26 weeks back
  });

  it('heat levels', () => {
    expect([0, 60, 1800, 4000, 9000].map(heatLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});
