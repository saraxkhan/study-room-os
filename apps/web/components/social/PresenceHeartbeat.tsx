'use client';

import { useEffect } from 'react';

export function PresenceHeartbeat({
  status = 'online',
  roomId = null,
}: {
  status?: 'online' | 'studying' | 'away';
  roomId?: string | null;
}) {
  useEffect(() => {
    const send = (nextStatus: 'online' | 'studying' | 'away', keepalive = false) => {
      if (document.visibilityState === 'hidden' && nextStatus !== 'away') return;
      void fetch('/api/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, roomId }),
        keepalive,
      }).catch(() => {});
    };

    send(status);
    const id = setInterval(() => send(status), 60_000);

    const onVis = () => {
      if (document.visibilityState === 'hidden') send('away', true);
      else send(status);
    };
    const onUnload = () => send('away', true);

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onUnload);

    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [status, roomId]);

  return null;
}
