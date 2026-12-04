'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Command } from 'cmdk';
import {
  BookOpen,
  Columns2,
  FileText,
  Home,
  Link2,
  Pause,
  PenTool,
  Play,
  PlayCircle,
  Settings,
  SkipForward,
  Square,
  StopCircle,
} from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';

export function CommandPalette({
  open,
  onOpenChange,
  timerState,
  isOwner,
  hasActiveSession,
  onSwitchView,
  onCopyInvite,
  onStartSession,
  onEndSession,
  onOpenSettings,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timerState: RoomTimerState;
  isOwner: boolean;
  hasActiveSession: boolean;
  onSwitchView: (view: 'board' | 'notes' | 'split') => void;
  onCopyInvite: () => void;
  onStartSession: () => void;
  onEndSession: () => void;
  onOpenSettings: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const isRunning = timerState.timer?.status === 'running';
  const isPaused = timerState.timer?.status === 'paused';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg" hideClose>
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command className="bg-surface text-fg flex flex-col">
          <Command.Input
            placeholder="Type a command or search..."
            className="border-border text-fg placeholder:text-subtle h-12 w-full border-b bg-transparent px-4 text-sm outline-none"
          />
          <Command.List className="max-h-72 overflow-y-auto p-2">
            <Command.Empty className="text-muted py-6 text-center text-sm">
              No matching commands.
            </Command.Empty>

            <Command.Group
              heading="Timer"
              className="text-muted px-2 py-1.5 font-mono text-[11px] uppercase"
            >
              {!isRunning && !isPaused && (
                <CommandItem onSelect={() => run(timerState.start)}>
                  <Play className="size-4" /> Start focus timer
                </CommandItem>
              )}
              {isRunning && (
                <CommandItem onSelect={() => run(timerState.pause)}>
                  <Pause className="size-4" /> Pause timer
                </CommandItem>
              )}
              {isPaused && (
                <CommandItem onSelect={() => run(timerState.resume)}>
                  <Play className="size-4" /> Resume timer
                </CommandItem>
              )}
              <CommandItem onSelect={() => run(timerState.skip)}>
                <SkipForward className="size-4" /> Skip current phase
              </CommandItem>
              <CommandItem onSelect={() => run(timerState.reset)}>
                <Square className="size-4" /> Reset timer
              </CommandItem>
            </Command.Group>

            <Command.Group
              heading="Workspace"
              className="text-muted px-2 py-1.5 font-mono text-[11px] uppercase"
            >
              <CommandItem onSelect={() => run(() => onSwitchView('board'))}>
                <PenTool className="size-4" /> Switch to Whiteboard
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSwitchView('notes'))}>
                <FileText className="size-4" /> Switch to Notes
              </CommandItem>
              <CommandItem onSelect={() => run(() => onSwitchView('split'))}>
                <Columns2 className="size-4" /> Switch to Split View
              </CommandItem>
            </Command.Group>

            <Command.Group
              heading="Room & Session"
              className="text-muted px-2 py-1.5 font-mono text-[11px] uppercase"
            >
              <CommandItem onSelect={() => run(onCopyInvite)}>
                <Link2 className="size-4" /> Copy invite link
              </CommandItem>
              {hasActiveSession ? (
                <CommandItem onSelect={() => run(onEndSession)}>
                  <StopCircle className="size-4" /> End study session
                </CommandItem>
              ) : (
                <CommandItem onSelect={() => run(onStartSession)}>
                  <PlayCircle className="size-4" /> Start study session
                </CommandItem>
              )}
              {isOwner && (
                <CommandItem onSelect={() => run(onOpenSettings)}>
                  <Settings className="size-4" /> Open room settings
                </CommandItem>
              )}
            </Command.Group>

            <Command.Group
              heading="Navigation"
              className="text-muted px-2 py-1.5 font-mono text-[11px] uppercase"
            >
              <CommandItem onSelect={() => run(() => router.push('/dashboard'))}>
                <Home className="size-4" /> Go to Dashboard
              </CommandItem>
              <CommandItem onSelect={() => run(() => router.push('/study'))}>
                <BookOpen className="size-4" /> Study Flashcards
              </CommandItem>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function CommandItem({ children, onSelect }: { children: React.ReactNode; onSelect: () => void }) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="text-fg aria-selected:bg-surface-2 aria-selected:text-accent flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm"
    >
      {children}
    </Command.Item>
  );
}
