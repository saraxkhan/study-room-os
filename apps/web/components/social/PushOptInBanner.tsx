'use client';

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { publicEnv } from '@/lib/env';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Contextual Web Push opt-in banner (only shown after user has created/joined a room).
 */
export function PushOptInBanner({ hasRooms }: { hasRooms: boolean }) {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const vapidKey = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

  useEffect(() => {
    if (!hasRooms || !vapidKey) return;
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }
    if (Notification.permission === 'default') {
      setVisible(true);
    }
  }, [hasRooms, vapidKey]);

  if (!visible || !vapidKey) return null;

  const enablePush = async () => {
    setLoading(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setVisible(false);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const appServerKey = urlBase64ToUint8Array(vapidKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
      const json = sub.toJSON();
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: json.keys,
        }),
      });
      if (!res.ok) throw new Error('Subscribe failed');
      toast.success('Push reminders enabled');
      setVisible(false);
    } catch {
      toast.error('Could not enable browser push notifications');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel border-accent/30 bg-accent-soft/20 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5">
        <BellRing className="text-accent size-4" />
        <span>
          Get gentle reminders when friends invite you or a scheduled study session starts.
        </span>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={() => setVisible(false)}>
          Not now
        </Button>
        <Button variant="primary" size="sm" onClick={enablePush} disabled={loading}>
          {loading ? 'Enabling...' : 'Enable Notifications'}
        </Button>
      </div>
    </div>
  );
}
