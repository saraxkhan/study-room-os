'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { relativeTime } from '@/lib/utils';
import type { Notification } from '@/lib/supabase/types';

function describeNotification(n: Notification): { text: string; href: string } {
  const p = n.payload ?? {};
  switch (n.type) {
    case 'room_invite':
      return {
        text: `${String(p.fromName || 'A friend')} invited you to ${String(p.roomName || 'a study room')}`,
        href: p.slug ? `/r/${String(p.slug)}` : '/dashboard',
      };
    case 'friend_request':
      return {
        text: `${String(p.fromName || 'Someone')} sent you a friend request`,
        href: '/dashboard',
      };
    case 'friend_accepted':
      return {
        text: `${String(p.fromName || 'Your friend')} accepted your friend request`,
        href: '/dashboard',
      };
    case 'session_reminder':
      return {
        text: `Upcoming session: ${String(p.title || 'Study session')} (${String(p.roomName || '')})`,
        href: p.roomId ? `/room/${String(p.roomId)}` : '/dashboard',
      };
    default:
      return { text: 'New notification', href: '/dashboard' };
  }
}

export function NotificationBell({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications');
      if (!res.ok) return;
      const json = (await res.json()) as { notifications: Notification[]; unreadCount: number };
      setItems(json.notifications);
      setUnreadCount(json.unreadCount);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void load();
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as Notification;
          setItems((prev) => [row, ...prev].slice(0, 50));
          setUnreadCount((c) => c + 1);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, load]);

  const markAllRead = async () => {
    await fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
    setUnreadCount(0);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="relative" aria-label="Notifications">
          <Bell className="size-4" />
          {unreadCount > 0 && (
            <span className="bg-accent absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full font-mono text-[9px] font-bold text-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-80 sm:w-96">
        <div className="border-border/60 flex items-center justify-between border-b pb-3 pr-8">
          <h2 className="text-sm font-semibold">Notifications</h2>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead} className="h-7 px-2 text-xs">
              <CheckCheck className="mr-1 size-3.5" /> Mark all read
            </Button>
          )}
        </div>

        <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-muted py-8 text-center text-xs">No notifications yet.</p>
          ) : (
            items.map((n) => {
              const desc = describeNotification(n);
              return (
                <Link
                  key={n.id}
                  href={desc.href}
                  onClick={() => setOpen(false)}
                  className={`hover:border-accent/40 block rounded-lg border p-3 text-xs transition-colors ${
                    n.read_at
                      ? 'border-border/50 bg-surface-2/40 text-muted'
                      : 'border-accent/40 bg-accent-soft/30 text-fg'
                  }`}
                >
                  <p className="font-medium">{desc.text}</p>
                  <p className="text-muted mt-1 font-mono text-[10px]">
                    {relativeTime(n.created_at)}
                  </p>
                </Link>
              );
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
