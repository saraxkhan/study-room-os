'use client';

import { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';

interface ActivityData {
  stats: Record<string, { blocks_completed: number; focus_minutes: number; events: number }>;
  streak: number;
}

export function RoomStats({ roomId }: { roomId: string }) {
  const [data, setData] = useState<ActivityData | null>(null);

  useEffect(() => {
    let active = true;
    const fetchActivity = async () => {
      try {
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
      <div className="panel flex h-24 items-center justify-center text-sm text-muted">
        Loading stats...
      </div>
    );
  }

  const totalBlocks = Object.values(data.stats).reduce((acc, curr) => acc + curr.blocks_completed, 0);

  return (
    <div className="panel p-4 space-y-2">
      <h3 className="text-sm font-semibold text-fg">Room Stats</h3>
      <div className="flex justify-between text-sm">
        <span className="text-muted">Current Streak</span>
        <div className="flex items-center gap-1 font-medium text-accent">
          <Flame className="size-4" />
          <span>{data.streak} days</span>
        </div>
      </div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">Total Focus Blocks</span>
        <span className="font-medium text-fg">{totalBlocks}</span>
      </div>
    </div>
  );
}
