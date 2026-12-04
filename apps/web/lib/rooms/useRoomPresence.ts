'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/lib/supabase/types';

export type PresenceStatus = 'focusing' | 'break' | 'idle';

export type RoomPresenceMember = {
  userId: string;
  name: string;
  color: string;
  avatarUrl: string | null;
  status: PresenceStatus;
  micOn: boolean;
  speaking: boolean;
  joinedAt: string;
};

export function useRoomPresence({
  roomId,
  profile,
  status,
  micOn,
  speaking,
  activeSessionId,
}: {
  roomId: string;
  profile: Profile;
  status: PresenceStatus;
  micOn: boolean;
  speaking: boolean;
  activeSessionId?: string | null;
}) {
  const supabase = createClient();
  const [members, setMembers] = useState<RoomPresenceMember[]>([]);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const joinedAtRef = useRef(new Date().toISOString());
  const activeSessionRef = useRef(activeSessionId);
  activeSessionRef.current = activeSessionId;

  const currentPayloadRef = useRef<RoomPresenceMember>({
    userId: profile.id,
    name: profile.display_name,
    color: profile.color,
    avatarUrl: profile.avatar_url,
    status,
    micOn,
    speaking,
    joinedAt: joinedAtRef.current,
  });

  currentPayloadRef.current = {
    userId: profile.id,
    name: profile.display_name,
    color: profile.color,
    avatarUrl: profile.avatar_url,
    status,
    micOn,
    speaking,
    joinedAt: joinedAtRef.current,
  };

  useEffect(() => {
    let active = true;
    const channel = supabase.channel(`room:${roomId}`, {
      config: { presence: { key: profile.id } },
    });
    channelRef.current = channel;

    const syncMembers = () => {
      if (!active) return;
      const state = channel.presenceState<RoomPresenceMember>();
      const list: RoomPresenceMember[] = [];
      for (const entries of Object.values(state)) {
        const first = entries[0];
        if (first && first.userId) {
          list.push(first);
        }
      }
      setMembers(list);
    };

    channel
      .on('presence', { event: 'sync' }, syncMembers)
      .on('broadcast', { event: 'reaction' }, ({ payload }) => {
        const p = payload as { userId?: string; emoji?: string } | undefined;
        if (!active || !p?.userId || !p?.emoji) return;
        const uid = p.userId;
        const emoji = p.emoji;
        setReactions((prev) => ({ ...prev, [uid]: emoji }));
        setTimeout(() => {
          if (!active) return;
          setReactions((prev) => {
            if (prev[uid] !== emoji) return prev;
            const next = { ...prev };
            delete next[uid];
            return next;
          });
        }, 4000);
      })
      .subscribe(async (subStatus) => {
        if (!active) return;
        if (subStatus === 'SUBSCRIBED') {
          setRealtimeConnected(true);
          await channel.track(currentPayloadRef.current);
          // Emit joined activity event once per mount
          void fetch('/api/activity', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roomId,
              type: 'joined',
              sessionId: activeSessionRef.current ?? undefined,
            }),
          }).catch(() => {});
        } else if (subStatus === 'CLOSED' || subStatus === 'CHANNEL_ERROR') {
          setRealtimeConnected(false);
        }
      });

    const emitLeft = () => {
      try {
        const payload = JSON.stringify({
          roomId,
          type: 'left',
          sessionId: activeSessionRef.current ?? undefined,
        });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/activity', blob);
        } else {
          void fetch('/api/activity', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          });
        }
      } catch {
        // ignore unload errors
      }
    };

    window.addEventListener('pagehide', emitLeft);

    return () => {
      active = false;
      window.removeEventListener('pagehide', emitLeft);
      emitLeft();
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomId, profile.id, supabase]);

  // Re-track presence whenever status, micOn, speaking, or profile updates
  useEffect(() => {
    const channel = channelRef.current;
    if (!channel || !realtimeConnected) return;
    void channel.track(currentPayloadRef.current);
  }, [realtimeConnected, status, micOn, speaking, profile.display_name, profile.color]);

  const getPresentUserIds = useCallback(() => {
    const ids = members.map((m) => m.userId);
    return ids.includes(profile.id) ? ids : [profile.id, ...ids];
  }, [members, profile.id]);

  const sendReaction = useCallback(
    (emoji: string) => {
      setReactions((prev) => ({ ...prev, [profile.id]: emoji }));
      setTimeout(() => {
        setReactions((prev) => {
          if (prev[profile.id] !== emoji) return prev;
          const next = { ...prev };
          delete next[profile.id];
          return next;
        });
      }, 4000);
      void channelRef.current?.send({
        type: 'broadcast',
        event: 'reaction',
        payload: { userId: profile.id, emoji },
      });
    },
    [profile.id],
  );

  return { members, realtimeConnected, getPresentUserIds, reactions, sendReaction };
}
