'use client';

import { useEffect, useState } from 'react';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { createClient } from '@/lib/supabase/client';
import { publicEnv } from '@/lib/env';

export type YDocStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Connects to the Hocuspocus server for a specific document name.
 * Re-authenticates automatically when the Supabase session refreshes.
 */
export function useYDoc(roomId: string, name: 'notes' | 'board') {
  const [doc] = useState(() => new Y.Doc());
  const [provider, setProvider] = useState<HocuspocusProvider | null>(null);
  const [status, setStatus] = useState<YDocStatus>('connecting');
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
          if (active) setStatus(status as YDocStatus);
        },
      });
      setProvider(hp);
    };

    void connect();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: string, session: unknown) => {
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

  return { doc, provider, status };
}
