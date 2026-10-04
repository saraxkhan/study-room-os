'use client';

import { useEffect, useState } from 'react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Flame } from 'lucide-react';

interface ActivityData {
  stats: Record<string, { blocks_completed: number; focus_minutes: number; events: number }>;
  streak: number;
}

export function ActivityHeatmap({ roomId }: { roomId: string }) {
  const [data, setData] = useState<ActivityData | null>(null);

  useEffect(() => {
    let active = true;
    const fetchActivity = async () => {
      try {
        // Send local timezone offset to group dates correctly
        const tzOffset = new Date().getTimezoneOffset();
        const res = await fetch(`/api/rooms/${roomId}/activity?tzOffset=${tzOffset}`);
        if (!res.ok) throw new Error('Failed to fetch activity');
        const json = await res.json();
        if (active) setData(json);
      } catch (err) {
        console.error(err);
      }
    };
    void fetchActivity();
    return () => { active = false; };
  }, [roomId]);

  if (!data) {
    return (
      <div className="panel flex h-48 items-center justify-center text-sm text-muted">
        Loading activity...
      </div>
    );
  }

  // Generate last 90 days grid
  const days = [];
  const today = new Date();
  for (let i = 89; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    if (!dateStr) continue;
    days.push({
      dateStr,
      blocks: data.stats[dateStr]?.blocks_completed || 0,
    });
  }

  return (
    <div className="panel p-6">
      <div className="mb-6 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-fg">Activity</h3>
        <div className="flex items-center gap-1.5 text-sm font-medium text-accent">
          <Flame className="size-4" />
          <span>{data.streak} day streak</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 overflow-x-auto pb-2">
        {/* Simplified grid layout for heatmap (7 rows x ~13 cols) */}
        <div className="grid grid-flow-col grid-rows-7 gap-1">
          {days.map((day) => {
            let tone = 'bg-surface-2';
            if (day.blocks > 0) tone = 'bg-accent/30';
            if (day.blocks > 3) tone = 'bg-accent/60';
            if (day.blocks > 6) tone = 'bg-accent';

            return (
              <Tooltip
                key={day.dateStr}
                content={`${day.blocks} blocks on ${day.dateStr}`}
                side="top"
              >
                <div className={cn('size-3 rounded-[2px]', tone)} />
              </Tooltip>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>Less</span>
          <div className="flex items-center gap-1">
            <div className="size-3 rounded-[2px] bg-surface-2" />
            <div className="size-3 rounded-[2px] bg-accent/30" />
            <div className="size-3 rounded-[2px] bg-accent/60" />
            <div className="size-3 rounded-[2px] bg-accent" />
          </div>
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
