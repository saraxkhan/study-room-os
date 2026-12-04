'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { ActivityEvent } from '@/lib/supabase/types';

export function ActivityFeed({ roomId }: { roomId: string }) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const supabase = createClient();

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      const { data } = await supabase
        .from('activity_events')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (active && data) {
        setEvents(data);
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
      void channel.unsubscribe();
    };
  }, [roomId, supabase]);

  if (events.length === 0) return null;

  return (
    <div className="space-y-3 pt-4">
      <h3 className="text-muted text-xs font-semibold uppercase tracking-wider">Activity</h3>
      <div className="h-48 overflow-y-auto pr-3">
        <div className="space-y-4">
          {events.map((event) => (
            <div key={event.id} className="text-muted flex gap-2 text-xs">
              <span className="text-accent">•</span>
              <span className="flex-1">
                {event.type === 'session_ended'
                  ? 'A focus session was completed.'
                  : event.type === 'note_edited'
                    ? 'Room notes were updated.'
                    : event.type === 'joined'
                      ? 'A new member joined the room.'
                      : `Activity: ${event.type}`}
              </span>
              <span className="shrink-0 opacity-50">
                {new Date(event.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
