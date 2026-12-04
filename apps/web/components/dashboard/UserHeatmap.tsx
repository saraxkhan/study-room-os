'use client';

import { Flame } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { buildHeatmap, computeStreaks, heatLevel, qualifyingDays } from '@/lib/streaks';

export function UserHeatmap({
  focusData,
}: {
  focusData: { day: string; focus_seconds: number }[];
}) {
  const streakInfo = computeStreaks(qualifyingDays(focusData));
  const weeks = buildHeatmap(focusData, 26);

  return (
    <div className="panel p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-fg text-sm font-semibold">Focus Activity (Last 26 Weeks)</h3>
          <p className="text-muted text-xs">Days with 10+ minutes of focus count toward streaks.</p>
        </div>
        <div className="text-accent flex items-center gap-1.5 text-sm font-medium">
          <Flame className="size-4" />
          <span>{streakInfo.current} day streak</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 overflow-x-auto pb-2">
        <div className="flex gap-1">
          {weeks.map((col, wIdx) => (
            <div key={wIdx} className="grid grid-rows-7 gap-1">
              {col.map((cell) => {
                const level = heatLevel(cell.seconds);
                const minutes = Math.floor(cell.seconds / 60);
                const tone =
                  level === 0
                    ? 'bg-surface-2'
                    : level === 1
                      ? 'bg-accent/30'
                      : level === 2
                        ? 'bg-accent/55'
                        : level === 3
                          ? 'bg-accent/80'
                          : 'bg-accent';

                return (
                  <Tooltip
                    key={cell.day}
                    content={
                      cell.future
                        ? cell.day
                        : minutes > 0
                          ? `${minutes} focus min on ${cell.day}`
                          : `No focus time on ${cell.day}`
                    }
                    side="top"
                  >
                    <div
                      className={cn('size-3 rounded-[2px]', cell.future ? 'bg-surface-2/30' : tone)}
                    />
                  </Tooltip>
                );
              })}
            </div>
          ))}
        </div>

        <div className="text-muted flex items-center justify-between text-[10px]">
          <span>Less</span>
          <div className="flex items-center gap-1">
            <div className="bg-surface-2 size-3 rounded-[2px]" />
            <div className="bg-accent/30 size-3 rounded-[2px]" />
            <div className="bg-accent/55 size-3 rounded-[2px]" />
            <div className="bg-accent/80 size-3 rounded-[2px]" />
            <div className="bg-accent size-3 rounded-[2px]" />
          </div>
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
