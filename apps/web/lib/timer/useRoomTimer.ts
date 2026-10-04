'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import type { RoomTimer } from '@/lib/supabase/types';
import { progress as computeProgress, remainingSeconds, type TimerAction } from './compute';
import { useServerClock } from './useServerClock';

export type RoomTimerState = ReturnType<typeof useRoomTimer>;

/**
 * Subscribes to the server-authoritative timer row and renders a smooth local
 * countdown from server timestamps + measured clock offset. No per-second
 * network traffic. When the countdown hits zero, calls the idempotent
 * `advance` action once per cycle.
 */
export function useRoomTimer(roomId: string, getPresentUserIds: () => string[]) {
  const supabase = createClient();
  const { serverNow, synced, rtt } = useServerClock();
  const [timer, setTimer] = useState<RoomTimer | null>(null);
  const [remaining, setRemaining] = useState<number>(0);
  const [pending, setPending] = useState<TimerAction | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'error'>(
    'connecting',
  );
  const advancedForCycle = useRef<number | null>(null);
  const presentRef = useRef(getPresentUserIds);
  presentRef.current = getPresentUserIds;

  // Apply only rows that are newer than what we have (cycle, then updated_at).
  const applyRow = useCallback((row: RoomTimer) => {
    setTimer((prev) => {
      if (!prev) return row;
      if (row.cycle < prev.cycle) return prev;
      if (row.cycle === prev.cycle && row.updated_at < prev.updated_at) return prev;
      return row;
    });
  }, []);

  // Initial load + realtime subscription
  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data } = await supabase
        .from('room_timers')
        .select('*')
        .eq('room_id', roomId)
        .maybeSingle();
      if (active && data) applyRow(data);
    };
    void load();

    const channel = supabase
      .channel(`timer:${roomId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'room_timers', filter: `room_id=eq.${roomId}` },
        (payload: unknown) => applyRow((payload as { new: RoomTimer }).new),
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
          void load(); // catch anything missed while (re)connecting
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('error');
        } else if (status === 'CLOSED') {
          setRealtimeStatus('connecting');
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId, supabase, applyRow]);

  const send = useCallback(
    async (action: TimerAction, extra: Record<string, unknown> = {}) => {
      setPending(action);
      try {
        const res = await fetch(`/api/rooms/${roomId}/timer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, ...extra }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? 'Timer update failed');
        applyRow(json as RoomTimer);
      } catch (err) {
        if (action !== 'advance') toast.error((err as Error).message);
      } finally {
        setPending(null);
      }
    },
    [roomId, applyRow],
  );

  // Local render loop (250ms) + auto-advance
  useEffect(() => {
    if (!timer) return;
    const tick = () => {
      const now = serverNow();
      const r = remainingSeconds(timer, now);
      setRemaining(r);
      if (
        r <= 0 &&
        timer.status === 'running' &&
        timer.phase !== 'idle' &&
        advancedForCycle.current !== timer.cycle
      ) {
        advancedForCycle.current = timer.cycle;
        // small jitter so N clients don't all hit the API in the same ms
        const jitter = Math.random() * 400;
        setTimeout(() => {
          void send('advance', {
            expectedCycle: timer.cycle,
            presentUserIds: presentRef.current(),
          });
        }, jitter);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [timer, serverNow, send]);

  const progress = timer ? computeProgress(timer, serverNow()) : 0;

  return {
    timer,
    remaining,
    progress,
    pending,
    synced,
    rtt,
    realtimeStatus,
    serverNow,
    start: () => send('start'),
    pause: () => send('pause'),
    resume: () => send('resume'),
    skip: () => send('skip', { presentUserIds: presentRef.current() }),
    reset: () => send('reset'),
  };
}
