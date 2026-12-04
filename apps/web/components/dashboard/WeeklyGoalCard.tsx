import { Target } from 'lucide-react';

export function WeeklyGoalCard({
  focusMinutesThisWeek,
  goalMinutes,
  sessionsThisWeek,
  cardsReviewedThisWeek,
  bestDayLabel,
}: {
  focusMinutesThisWeek: number;
  goalMinutes: number;
  sessionsThisWeek: number;
  cardsReviewedThisWeek: number;
  bestDayLabel: string | null;
}) {
  const pct = Math.min(100, Math.round((focusMinutesThisWeek / Math.max(1, goalMinutes)) * 100));
  const hoursDone = (focusMinutesThisWeek / 60).toFixed(1);
  const hoursGoal = (goalMinutes / 60).toFixed(0);
  const radius = 26;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="panel flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
      <div className="flex items-center gap-4">
        <div className="relative flex size-16 shrink-0 items-center justify-center">
          <svg className="size-full -rotate-90" viewBox="0 0 64 64">
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              className="text-surface-2"
            />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              className="text-cyan transition-all"
              style={{ strokeDasharray: circ, strokeDashoffset: offset }}
            />
          </svg>
          <span className="absolute font-mono text-xs font-bold">{pct}%</span>
        </div>

        <div>
          <div className="flex items-center gap-1.5">
            <Target className="text-cyan size-3.5" />
            <p className="label-mono">Weekly Study Goal</p>
          </div>
          <p className="mt-0.5 text-lg font-bold">
            {hoursDone}h <span className="text-muted text-sm font-normal">/ {hoursGoal}h goal</span>
          </p>
          <p className="text-muted text-xs">
            {pct >= 100
              ? 'Weekly target reached — awesome consistency!'
              : 'Every short block builds momentum. Invite a friend to study together.'}
          </p>
        </div>
      </div>

      <div className="border-border/50 flex flex-wrap gap-5 border-t pt-3 text-xs sm:border-t-0 sm:pt-0">
        <div>
          <p className="label-mono">Sessions</p>
          <p className="mt-0.5 font-mono text-base font-semibold">{sessionsThisWeek}</p>
        </div>
        <div>
          <p className="label-mono">Cards Reviewed</p>
          <p className="mt-0.5 font-mono text-base font-semibold">{cardsReviewedThisWeek}</p>
        </div>
        <div>
          <p className="label-mono">Best Day</p>
          <p className="mt-0.5 font-mono text-base font-semibold">{bestDayLabel || '—'}</p>
        </div>
      </div>
    </div>
  );
}
