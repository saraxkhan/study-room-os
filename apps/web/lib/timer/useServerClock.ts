'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const SAMPLES = 5;
const RESYNC_MS = 60_000;

async function sample(): Promise<{ offset: number; rtt: number } | null> {
  try {
    const t0 = Date.now();
    const res = await fetch('/api/time', { cache: 'no-store' });
    const t1 = Date.now();
    if (!res.ok) return null;
    const { now } = (await res.json()) as { now: number };
    const rtt = t1 - t0;
    // Assume symmetric latency: server time corresponds to the midpoint.
    return { offset: now + rtt / 2 - t1, rtt };
  } catch {
    return null;
  }
}

/**
 * Estimates the offset between the local clock and the server clock using the
 * lowest-RTT of several samples (NTP-style). `serverNow()` = Date.now() + offset.
 */
export function useServerClock() {
  const offsetRef = useRef(0);
  const [offset, setOffset] = useState(0);
  const [rtt, setRtt] = useState<number | null>(null);
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sync = async () => {
      let best: { offset: number; rtt: number } | null = null;
      for (let i = 0; i < SAMPLES; i++) {
        const s = await sample();
        if (s && (!best || s.rtt < best.rtt)) best = s;
      }
      if (!cancelled && best) {
        offsetRef.current = best.offset;
        setOffset(best.offset);
        setRtt(best.rtt);
        setSynced(true);
      }
    };
    void sync();
    const id = setInterval(sync, RESYNC_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  return { serverNow, offset, rtt, synced };
}
