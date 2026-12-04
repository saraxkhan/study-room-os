'use client';

import { useState } from 'react';
import { useRoomTimer } from '@/lib/timer/useRoomTimer';

import { TimerHud } from '@/components/room/TimerHud';
import { NotesEditor } from '@/components/room/NotesEditor';
import { VoicePanel } from '@/components/room/VoicePanel';
import { Whiteboard } from '@/components/room/Whiteboard';
import { PresenceList } from '@/components/room/PresenceList';
import { RoomStats } from '@/components/room/RoomStats';
import { ActivityFeed } from '@/components/room/ActivityFeed';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/supabase/types';

export default function RoomLayout({ roomId, profile }: { roomId: string; profile: Profile }) {
  const [activeTab, setActiveTab] = useState<'notes' | 'board'>('notes');

  const timerState = useRoomTimer(roomId, () => []);

  const isFocusing = timerState.timer?.phase === 'focus' && timerState.timer?.status === 'running';

  return (
    <div className="bg-bg flex h-dvh overflow-hidden">
      {/* Left Sidebar */}
      <aside className="border-border/50 bg-surface flex w-[320px] shrink-0 flex-col border-r">
        <div className="p-4">
          <TimerHud state={timerState} />
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
          <PresenceList roomId={roomId} isFocusing={isFocusing} currentUser={profile} />
          <RoomStats roomId={roomId} />
          <ActivityFeed roomId={roomId} />
        </div>

        <div className="border-border/50 mt-auto border-t">
          <VoicePanel roomId={roomId} timerState={timerState} />
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="border-border/50 bg-surface flex h-12 shrink-0 items-center border-b px-4">
          <nav className="flex space-x-1" role="tablist" aria-label="Workspace panels">
            <button
              role="tab"
              aria-selected={activeTab === 'notes'}
              onClick={() => setActiveTab('notes')}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === 'notes' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
              )}
            >
              Notes
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'board'}
              onClick={() => setActiveTab('board')}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === 'board' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg',
              )}
            >
              Whiteboard
            </button>
          </nav>
        </div>

        <div className="bg-surface relative flex-1 overflow-hidden">
          {/* Keep both editors mounted so switching tabs never tears down Yjs providers */}
          <div
            aria-hidden={activeTab !== 'notes'}
            className={cn(
              'absolute inset-0',
              activeTab === 'notes'
                ? 'pointer-events-auto visible z-10 opacity-100'
                : 'pointer-events-none invisible z-0 opacity-0',
            )}
          >
            <NotesEditor roomId={roomId} profile={profile} />
          </div>

          <div
            aria-hidden={activeTab !== 'board'}
            className={cn(
              'absolute inset-0',
              activeTab === 'board'
                ? 'pointer-events-auto visible z-10 opacity-100'
                : 'pointer-events-none invisible z-0 opacity-0',
            )}
          >
            <Whiteboard roomId={roomId} profile={profile} />
          </div>
        </div>
      </main>
    </div>
  );
}
