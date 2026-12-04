'use client';

import Link from 'next/link';
import { ArrowLeft, Command, History, Link2, Settings } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/badge';
import { ThemeToggle } from '@/components/ThemeToggle';
import { PresenceStack } from './PresenceList';
import { SessionControls } from './SessionControls';
import { publicEnv } from '@/lib/env';
import type { RoomPresenceMember } from '@/lib/rooms/useRoomPresence';
import type { Room, Session } from '@/lib/supabase/types';

export function TopBar({
  room,
  isOwner,
  currentUserId,
  members,
  activeSession,
  latestEndedSessionId,
  transcriptionCapable,
  onSessionStarted,
  onSessionEnded,
  getNotesText,
  getBoardLabels,
  onOpenSettings,
  onOpenCommandPalette,
  startSessionOpen,
  onStartSessionOpenChange,
  endSessionOpen,
  onEndSessionOpenChange,
}: {
  room: Room;
  isOwner: boolean;
  currentUserId: string;
  members: RoomPresenceMember[];
  activeSession: Session | null;
  latestEndedSessionId?: string | null;
  transcriptionCapable: boolean;
  onSessionStarted: (s: Session) => void;
  onSessionEnded: (id: string) => void;
  getNotesText: () => string;
  getBoardLabels: () => string[];
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  startSessionOpen: boolean;
  onStartSessionOpenChange: (open: boolean) => void;
  endSessionOpen: boolean;
  onEndSessionOpenChange: (open: boolean) => void;
}) {
  const copyInvite = async () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : publicEnv.NEXT_PUBLIC_APP_URL;
    const url = `${origin}/r/${room.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Invite link copied to clipboard');
    } catch {
      toast.error(`Copy failed — link: ${url}`);
    }
  };

  return (
    <header className="h-13 border-border/60 bg-surface flex shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Link
          href="/dashboard"
          className="text-muted hover:bg-surface-2 hover:text-fg inline-flex size-9 items-center justify-center rounded-md transition-colors"
          aria-label="Back to dashboard"
          title="Back to dashboard"
        >
          <ArrowLeft className="size-4" />
        </Link>

        <h1 className="text-fg truncate text-sm font-semibold tracking-tight sm:text-base">
          {room.name}
        </h1>

        <Button
          variant="outline"
          size="sm"
          onClick={copyInvite}
          className="h-8 gap-1.5 px-2.5 text-xs"
          title="Copy room invite link"
        >
          <Link2 className="size-3.5" />
          <span className="hidden md:inline">Copy Invite</span>
        </Button>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div className="hidden sm:block">
          <PresenceStack members={members} currentUserId={currentUserId} />
        </div>

        <SessionControls
          room={room}
          activeSession={activeSession}
          transcriptionCapable={transcriptionCapable}
          onSessionStarted={onSessionStarted}
          onSessionEnded={onSessionEnded}
          getNotesText={getNotesText}
          getBoardLabels={getBoardLabels}
          startOpenExternal={startSessionOpen}
          onStartOpenChange={onStartSessionOpenChange}
          endOpenExternal={endSessionOpen}
          onEndOpenChange={onEndSessionOpenChange}
        />

        {latestEndedSessionId && (
          <Link
            href={`/room/${room.id}/replay/${latestEndedSessionId}`}
            className="hidden lg:inline-flex"
            title="Replay latest session"
          >
            <Button variant="ghost" size="icon-sm" aria-label="Replay latest session">
              <History className="size-4" />
            </Button>
          </Link>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={onOpenCommandPalette}
          className="text-muted hidden h-8 gap-1.5 px-2 text-xs md:inline-flex"
          aria-label="Open command palette"
        >
          <Command className="size-3.5" />
          <Kbd>⌘K</Kbd>
        </Button>

        {isOwner && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onOpenSettings}
            aria-label="Room settings"
            title="Room settings"
          >
            <Settings className="size-4" />
          </Button>
        )}

        <ThemeToggle />
      </div>
    </header>
  );
}
