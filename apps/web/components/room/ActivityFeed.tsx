'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { formatActivityLabel } from '@/lib/activity/format';
import { relativeTime } from '@/lib/utils';
import type { ActivityEvent } from '@/lib/supabase/types';

export function ActivityFeed({
  roomId,
  memberNames = {},
}: {
  roomId: string;
  memberNames?: Record<string, string>;
}) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [namesMap, setNamesMap] = useState<Record<string, string>>(memberNames);
  const supabase = createClient();

  useEffect(() => {
    setNamesMap((prev) => ({ ...prev, ...memberNames }));
  }, [memberNames]);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      const { data } = await supabase
        .from('activity_events')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!active || !data) return;
      setEvents(data);

      const userIds = Array.from(
        new Set(data.map((e) => e.user_id).filter((id): id is string => Boolean(id))),
      );
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, display_name')
          .in('id', userIds);
        if (active && profiles) {
          const map: Record<string, string> = {};
          for (const p of profiles) map[p.id] = p.display_name;
          setNamesMap((prev) => ({ ...map, ...prev }));
        }
      }
    };

    void fetchInitial();

    const channel = supabase
      .channel(`room:${roomId}:activity`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_events',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (active) {
            setEvents((prev) => [payload.new as ActivityEvent, ...prev].slice(0, 50));
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId, supabase]);

  return (
    <div className="space-y-3">
      <h3 className="label-mono">Activity</h3>
      {events.length === 0 ? (
        <p className="text-muted text-xs">No activity yet in this room.</p>
      ) : (
        <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
          {events.map((event) => {
            const actorName = event.user_id ? namesMap[event.user_id] : 'System';
            const label = formatActivityLabel(
              event.type,
              actorName,
              event.payload as Record<string, unknown>,
            );
            return (
              <div key={event.id} className="text-muted flex gap-2 text-xs">
                <span className="text-accent">•</span>
                <span className="text-fg/85 flex-1">{label}</span>
                <span className="shrink-0 font-mono text-[10px] opacity-60">
                  {relativeTime(event.created_at)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
