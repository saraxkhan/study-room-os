'use client';

import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Flame } from 'lucide-react';
import { computeStreaks } from '@/lib/streaks';

export function UserHeatmap({
  focusData,
}: {
  focusData: { day: string; focus_seconds: number }[];
}) {
  const dataMap = new Map(focusData.map((d) => [d.day, d.focus_seconds]));

  // Calculate streaks based on days with >0 focus
  const activeDates = focusData.filter((d) => d.focus_seconds > 0).map((d) => d.day);
  const streakInfo = computeStreaks(activeDates);

  // Generate last 182 days grid (26 weeks)
  const days = [];
  const today = new Date();
  // Adjust for local timezone for correct "today" definition
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());

  for (let i = 181; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    if (!dateStr) continue;

    days.push({
      dateStr,
      focus_seconds: dataMap.get(dateStr) || 0,
    });
  }

  return (
    <div className="panel p-6">
      <div className="mb-6 flex items-center justify-between">
        <h3 className="text-fg text-sm font-semibold">Activity (Last 26 Weeks)</h3>
        <div className="text-accent flex items-center gap-1.5 text-sm font-medium">
          <Flame className="size-4" />
          <span>{streakInfo.current} day streak</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 overflow-x-auto pb-2">
        <div className="grid grid-flow-col grid-rows-7 gap-1">
          {days.map((day) => {
            const minutes = Math.floor(day.focus_seconds / 60);
            let tone = 'bg-surface-2';
            if (minutes > 0) tone = 'bg-accent/30';
            if (minutes >= 25) tone = 'bg-accent/60';
            if (minutes >= 60) tone = 'bg-accent';

            return (
              <Tooltip
                key={day.dateStr}
                content={
                  minutes > 0
                    ? `${minutes} focus minutes on ${day.dateStr}`
                    : `No focus time on ${day.dateStr}`
                }
                side="top"
              >
                <div className={cn('size-3 rounded-[2px]', tone)} />
              </Tooltip>
            );
          })}
        </div>
        <div className="text-muted flex items-center justify-between text-[10px]">
          <span>Less</span>
          <div className="flex items-center gap-1">
            <div className="bg-surface-2 size-3 rounded-[2px]" />
            <div className="bg-accent/30 size-3 rounded-[2px]" />
            <div className="bg-accent/60 size-3 rounded-[2px]" />
            <div className="bg-accent size-3 rounded-[2px]" />
          </div>
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
