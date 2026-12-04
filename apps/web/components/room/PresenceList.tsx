'use client';

import { Mic, MicOff } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { RoomPresenceMember } from '@/lib/rooms/useRoomPresence';

/** Compact overlapping avatars in the TopBar with speaking pulse rings. */
export function PresenceStack({
  members,
  currentUserId,
  reactions = {},
}: {
  members: RoomPresenceMember[];
  currentUserId: string;
  reactions?: Record<string, string>;
}) {
  const visible = members.slice(0, 6);
  const overflow = Math.max(0, members.length - visible.length);

  return (
    <div className="flex items-center -space-x-2" aria-label={`${members.length} online`}>
      {visible.map((m) => (
        <Tooltip
          key={m.userId}
          content={`${m.name}${m.userId === currentUserId ? ' (You)' : ''} · ${m.status}${m.speaking ? ' · speaking' : ''}`}
          side="bottom"
        >
          <div
            className={cn(
              'ring-surface relative rounded-full ring-2 transition-shadow',
              m.speaking && 'ring-cyan animate-[pulse-ring_1.6s_infinite]',
            )}
          >
            <Avatar src={m.avatarUrl} name={m.name} size={28} color={m.color} />
            {reactions[m.userId] && (
              <span className="bg-elevated absolute -right-1.5 -top-2.5 rounded-full px-1 text-xs shadow">
                {reactions[m.userId]}
              </span>
            )}
          </div>
        </Tooltip>
      ))}
      {overflow > 0 && (
        <div className="border-border bg-surface-2 text-muted ring-surface flex size-7 items-center justify-center rounded-full border font-mono text-[10px] ring-2">
          +{overflow}
        </div>
      )}
    </div>
  );
}

/** Detailed member presence list for the right sidebar / mobile Members tab. */
export function PresenceList({
  members,
  currentUserId,
  isFocusing,
}: {
  members: RoomPresenceMember[];
  currentUserId: string;
  isFocusing: boolean;
}) {
  return (
    <div className="space-y-3">
      <h3 className="label-mono">Online ({members.length})</h3>
      {members.length === 0 ? (
        <p className="text-muted text-xs">Connecting presence...</p>
      ) : (
        <div className="space-y-2.5">
          {members.map((m) => (
            <div key={m.userId} className="flex items-center gap-3">
              <div className="relative">
                <div
                  className={cn(
                    'rounded-full',
                    m.speaking && 'ring-cyan animate-[pulse-ring_1.6s_infinite] ring-2',
                  )}
                >
                  <Avatar src={m.avatarUrl} name={m.name} size={32} color={m.color} />
                </div>
                <div
                  className="border-surface bg-bg text-muted absolute -bottom-1 -right-1 rounded-full border-2 p-0.5"
                  aria-label={m.micOn ? 'Mic on' : 'Mic muted'}
                >
                  {m.micOn && !isFocusing ? (
                    <Mic className="text-cyan size-2.5" />
                  ) : (
                    <MicOff className={cn('size-2.5', isFocusing ? 'text-warn' : 'text-muted')} />
                  )}
                </div>
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-fg truncate text-sm font-medium">
                  {m.name} {m.userId === currentUserId && <span className="text-muted">(You)</span>}
                </span>
                <span className="text-muted text-[11px] capitalize">
                  {m.speaking ? 'Speaking' : m.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
