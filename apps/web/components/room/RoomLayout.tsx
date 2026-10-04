'use client';

import { useEffect, useState } from 'react';
import { useRoomTimer } from '@/lib/timer/useRoomTimer';
import { useServerClock } from '@/lib/timer/useServerClock';
import { TimerHud } from '@/components/room/TimerHud';
import { NotesEditor } from '@/components/room/NotesEditor';
import { VoicePanel } from '@/components/room/VoicePanel';
import { Whiteboard } from '@/components/room/Whiteboard';
import { PresenceList } from '@/components/room/PresenceList';
import { ActivityHeatmap } from '@/components/room/ActivityHeatmap';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/supabase/types';

export default function RoomLayout({
  roomId,
  profile,
}: {
  roomId: string;
  profile: Profile;
}) {
  const [activeTab, setActiveTab] = useState<'notes' | 'board'>('notes');
  const clock = useServerClock();
  const timerState = useRoomTimer(roomId, clock.offset);

  const isFocusing =
    timerState.timer?.phase === 'focus' && timerState.timer?.status === 'running';

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {/* Left Sidebar */}
      <aside className="flex w-[320px] shrink-0 flex-col border-r border-border/50 bg-surface">
        <div className="p-4">
          <TimerHud state={timerState} />
        </div>
        
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-6">
          <PresenceList roomId={roomId} isFocusing={isFocusing} currentUser={profile} />
          <ActivityHeatmap roomId={roomId} />
        </div>

        <div className="mt-auto border-t border-border/50">
          <VoicePanel roomId={roomId} timerState={timerState} />
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center border-b border-border/50 bg-surface px-4">
          <nav className="flex space-x-1">
            <button
              onClick={() => setActiveTab('notes')}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === 'notes' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
              )}
            >
              Notes
            </button>
            <button
              onClick={() => setActiveTab('board')}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                activeTab === 'board' ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
              )}
            >
              Whiteboard
            </button>
          </nav>
        </div>

        <div className="flex-1 overflow-hidden bg-surface relative">
          {/* Notes Layer */}
          <div
            className={cn(
              'absolute inset-0',
              activeTab === 'notes' ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
            )}
          >
            {activeTab === 'notes' && <NotesEditor roomId={roomId} profile={profile} />}
          </div>
          
          {/* Board Layer */}
          <div
            className={cn(
              'absolute inset-0',
              activeTab === 'board' ? 'pointer-events-auto opacity-100' : 'pointer-events-none z-[-1] opacity-0'
            )}
          >
            {activeTab === 'board' && <Whiteboard roomId={roomId} profile={profile} />}
          </div>
        </div>
      </main>
    </div>
  );
}
