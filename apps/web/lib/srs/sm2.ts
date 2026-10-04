export type Grade = 0 | 1 | 2 | 3 | 4 | 5; // UI maps: Again=1, Hard=3, Good=4, Easy=5

export type CardState = { ease: number; interval_days: number; repetitions: number };

export const GRADE_BUTTONS = [
  { key: '1', label: 'Again', grade: 1 as Grade },
  { key: '2', label: 'Hard', grade: 3 as Grade },
  { key: '3', label: 'Good', grade: 4 as Grade },
  { key: '4', label: 'Easy', grade: 5 as Grade },
] as const;

export function sm2(p: CardState, grade: Grade, nowMs: number = Date.now()) {
  let { ease, interval_days, repetitions } = p;
  if (grade < 3) {
    repetitions = 0;
    interval_days = 1;
  } else {
    repetitions += 1;
    interval_days =
      repetitions === 1 ? 1 : repetitions === 2 ? 6 : Math.round(interval_days * ease);
  }
  ease = Math.max(1.3, ease + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)));
  const due_at = new Date(nowMs + interval_days * 86_400_000).toISOString();
  return { ease, interval_days, repetitions, due_at };
}

/** Human preview of the next interval for a grade, e.g. "6d". */
export function previewInterval(p: CardState, grade: Grade): string {
  const { interval_days } = sm2(p, grade, 0);
  if (interval_days < 30) return `${interval_days}d`;
  if (interval_days < 365) return `${Math.round(interval_days / 30)}mo`;
  return `${(interval_days / 365).toFixed(1)}y`;
}
