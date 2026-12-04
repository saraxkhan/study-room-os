'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/avatar';

import { Mic, MicOff } from 'lucide-react';
import type { Profile } from '@/lib/supabase/types';

export function PresenceList({
  roomId,
  isFocusing,
  currentUser,
}: {
  roomId: string;
  isFocusing: boolean;
  currentUser: Profile;
}) {
  const [presences, setPresences] = useState<Record<string, { profile: Profile }>>({});
  const supabase = createClient();

  useEffect(() => {
    let active = true;
    const channel = supabase.channel(`room:${roomId}:presence`);

    channel
      .on('presence', { event: 'sync' }, () => {
        if (!active) return;
        const state = channel.presenceState();
        const next: Record<string, { profile: Profile }> = {};
        for (const id in state) {
          if (state[id] && state[id]![0]) {
            next[id] = state[id]![0] as unknown as { profile: Profile };
          }
        }
        setPresences(next);
      })
      .subscribe(async (status: string) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ profile: currentUser });
        }
      });

    return () => {
      active = false;
      void channel.unsubscribe();
    };
  }, [roomId, currentUser, supabase]);

  const users = Object.values(presences).map((p) => p.profile);

  return (
    <div className="space-y-4 pt-4">
      <h3 className="text-muted text-xs font-semibold uppercase tracking-wider">
        Online ({users.length})
      </h3>
      <div className="space-y-3">
        {users.map((u) => (
          <div key={u.id} className="flex items-center gap-3">
            <div className="relative">
              <Avatar src={u.avatar_url} name={u.display_name} size={32} color={u.color} />
              <div className="border-surface bg-bg text-muted absolute -bottom-1 -right-1 rounded-full border-2 p-0.5">
                {/* Normally we'd sync this with LiveKit speaking state, simplifying for UI */}
                {isFocusing ? (
                  <MicOff className="text-warn size-2.5" />
                ) : (
                  <Mic className="size-2.5" />
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-fg truncate text-sm font-medium">
                {u.display_name} {u.id === currentUser.id && '(You)'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
