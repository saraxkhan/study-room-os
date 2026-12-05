'use client';

import { useEffect, useState } from 'react';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { createClient } from '@/lib/supabase/client';
import { publicEnv } from '@/lib/env';
import { collabHttpHealthUrl, computeBackoffDelay } from '@/lib/retry';

export type YDocStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Connects to the Hocuspocus server for a specific document name.
 * Re-authenticates automatically when the Supabase session refreshes and pings /health
 * with exponential backoff during cold starts so Render Free wake-ups show progress.
 */
export function useYDoc(roomId: string, name: 'notes' | 'board') {
  const [doc] = useState(() => new Y.Doc());
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);
  const [status, setStatus] = useState<YDocStatus>('connecting');
  const [coldStarting, setColdStarting] = useState(false);
  const [wakeSeconds, setWakeSeconds] = useState(0);
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    let hp: HocuspocusProvider | null = null;

    const connect = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active || !session) return;

      hp = new HocuspocusProvider({
        url: publicEnv.NEXT_PUBLIC_COLLAB_WS_URL,
        name: `${roomId}:${name}`,
        document: doc,
        token: session.access_token,
        onStatus: ({ status }) => {
          if (active) {
            setStatus(status as YDocStatus);
            if (status === 'connected') {
              setColdStarting(false);
              setWakeSeconds(0);
            }
          }
        },
      });
      setProvider(hp);
    };

    void connect();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: string, session: unknown) => {
      if ((session as { access_token?: string })?.access_token && hp) {
        hp.configuration.token = (session as { access_token: string }).access_token;
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      if (hp) {
        hp.destroy();
        setProvider(null);
      }
    };
  }, [roomId, name, doc, supabase]);

  useEffect(() => {
    if (status === 'connected') {
      setColdStarting(false);
      return;
    }

    let cancelled = false;
    let attempt = 0;
    let timerId: number | null = null;
    const startedAt = Date.now();
    const healthUrl = collabHttpHealthUrl(publicEnv.NEXT_PUBLIC_COLLAB_WS_URL);

    const showColdStartTimer = window.setTimeout(() => {
      if (!cancelled) setColdStarting(true);
    }, 1500);

    const tickTimer = window.setInterval(() => {
      if (!cancelled) setWakeSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);

    const probe = async () => {
      if (cancelled) return;
      try {
        await fetch(healthUrl, { mode: 'no-cors', cache: 'no-store' });
      } catch {
        // Server still waking up
      }
      if (cancelled) return;
      const delay = computeBackoffDelay(attempt++, 1500, 12_000);
      timerId = window.setTimeout(() => void probe(), delay);
    };
    void probe();

    return () => {
      cancelled = true;
      window.clearTimeout(showColdStartTimer);
      window.clearInterval(tickTimer);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [status]);

  return { doc, provider, status, coldStarting, wakeSeconds };
}
