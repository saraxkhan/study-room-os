export const STREAK_MIN_SECONDS = 600; // >= 10 minutes of focus counts as a streak day

const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' in UTC */
export function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function dayToMs(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

/**
 * Given days (YYYY-MM-DD, UTC) that had >= 10 min focus, compute current and
 * longest streaks. A streak survives if today has no focus yet but yesterday does.
 * Input does not need to be sorted or unique.
 */
export function computeStreaks(days: string[], nowMs: number = Date.now()) {
  const unique = Array.from(new Set(days)).sort();
  if (unique.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const gap = (dayToMs(unique[i]!) - dayToMs(unique[i - 1]!)) / DAY_MS;
    run = gap === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }

  const set = new Set(unique);
  const today = utcDay(nowMs);
  const yesterday = utcDay(nowMs - DAY_MS);
  let cursor: string | null = set.has(today) ? today : set.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor && set.has(cursor)) {
    current++;
    cursor = utcDay(dayToMs(cursor) - DAY_MS);
  }

  return { current, longest: Math.max(longest, current) };
}

/** Filter daily_focus rows down to qualifying streak days. */
export function qualifyingDays(rows: { day: string; focus_seconds: number }[]): string[] {
  return rows.filter((r) => r.focus_seconds >= STREAK_MIN_SECONDS).map((r) => r.day);
}

/**
 * Build a GitHub-style heatmap grid: `weeks` columns × 7 rows (Sun..Sat),
 * ending with the current week. Each cell has the day and its seconds.
 */
export function buildHeatmap(
  rows: { day: string; focus_seconds: number }[],
  weeks = 26,
  nowMs: number = Date.now(),
) {
  const byDay = new Map(rows.map((r) => [r.day, r.focus_seconds]));
  const today = new Date(dayToMs(utcDay(nowMs)));
  const endOfWeek = new Date(today.getTime() + (6 - today.getUTCDay()) * DAY_MS);
  const start = endOfWeek.getTime() - (weeks * 7 - 1) * DAY_MS;
  const cells: { day: string; seconds: number; future: boolean }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: { day: string; seconds: number; future: boolean }[] = [];
    for (let d = 0; d < 7; d++) {
      const ms = start + (w * 7 + d) * DAY_MS;
      const day = utcDay(ms);
      col.push({ day, seconds: byDay.get(day) ?? 0, future: ms > today.getTime() });
    }
    cells.push(col);
  }
  return cells;
}

export function heatLevel(seconds: number): 0 | 1 | 2 | 3 | 4 {
  if (seconds <= 0) return 0;
  if (seconds < 25 * 60) return 1;
  if (seconds < 60 * 60) return 2;
  if (seconds < 2 * 60 * 60) return 3;
  return 4;
}
