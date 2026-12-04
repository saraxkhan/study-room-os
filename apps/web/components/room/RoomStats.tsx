'use client';

import { useEffect, useState } from 'react';
import { Flame, Trophy } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import type { RoomStatsSummary } from '@/lib/rooms/stats';

type RoomActivityResponse = RoomStatsSummary & {
  streak: number;
  longestStreak: number;
};

function formatHours(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = (mins / 60).toFixed(1);
  return `${h}h`;
}

export function RoomStats({ roomId }: { roomId: string }) {
  const [data, setData] = useState<RoomActivityResponse | null>(null);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomId}/activity`);
        if (!res.ok) return;
        const json = (await res.json()) as RoomActivityResponse;
        if (active) setData(json);
      } catch {
        // ignore transient network errors
      }
    };
    void fetchStats();
    const id = setInterval(fetchStats, 60_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [roomId]);

  if (!data) {
    return (
      <div className="panel space-y-3 p-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  }

  return (
    <div className="panel space-y-3 p-4">
      <h3 className="label-mono">Room Stats</h3>
      <div className="space-y-2 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">Your Streak</span>
          <div className="text-accent flex items-center gap-1 font-mono font-medium">
            <Flame className="size-3.5" />
            <span>{data.streak}d</span>
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">Total Focus</span>
          <span className="text-fg font-mono font-medium">
            {formatHours(data.totalFocusSeconds)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted">Sessions</span>
          <span className="text-fg font-mono font-medium">{data.sessionsCount}</span>
        </div>
      </div>

      {data.topContributors.length > 0 && (
        <div className="border-border/50 space-y-1.5 border-t pt-3">
          <div className="text-muted flex items-center gap-1 text-[11px] font-medium">
            <Trophy className="text-warn size-3" />
            <span>Top Contributors</span>
          </div>
          {data.topContributors.slice(0, 3).map((c) => (
            <div key={c.user_id} className="flex items-center justify-between text-xs">
              <span className="text-fg/90 truncate">{c.display_name}</span>
              <span className="text-muted font-mono">{formatHours(c.focus_seconds)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
