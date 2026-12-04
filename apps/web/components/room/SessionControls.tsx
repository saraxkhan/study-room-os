'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PlayCircle, StopCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatClock } from '@/lib/utils';
import type { Room, Session } from '@/lib/supabase/types';

export function SessionControls({
  room,
  activeSession,
  transcriptionCapable,
  onSessionStarted,
  onSessionEnded,
  getNotesText,
  getBoardLabels,
  startOpenExternal,
  onStartOpenChange,
  endOpenExternal,
  onEndOpenChange,
}: {
  room: Room;
  activeSession: Session | null;
  transcriptionCapable: boolean;
  onSessionStarted: (session: Session) => void;
  onSessionEnded: (sessionId: string) => void;
  getNotesText: () => string;
  getBoardLabels: () => string[];
  startOpenExternal?: boolean;
  onStartOpenChange?: (open: boolean) => void;
  endOpenExternal?: boolean;
  onEndOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [startOpen, setStartOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [withTranscription, setWithTranscription] = useState(false);
  const [loading, setLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const isStartOpen = startOpenExternal ?? startOpen;
  const setStartDialog = onStartOpenChange ?? setStartOpen;
  const isEndOpen = endOpenExternal ?? endOpen;
  const setEndDialog = onEndOpenChange ?? setEndOpen;

  useEffect(() => {
    if (!activeSession) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(activeSession.started_at).getTime();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [activeSession]);

  const canEnableTranscription = room.transcription_allowed && transcriptionCapable;

  useEffect(() => {
    if (!canEnableTranscription) setWithTranscription(false);
  }, [canEnableTranscription]);

  const handleStart = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcription: canEnableTranscription && withTranscription }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to start session');
        return;
      }
      onSessionStarted(data as Session);
      setStartDialog(false);
      toast.success('Study session started');
    } catch {
      toast.error('Network error starting session');
    } finally {
      setLoading(false);
    }
  };

  const handleEnd = async () => {
    if (!activeSession) return;
    setLoading(true);
    try {
      const notesText = getNotesText();
      const boardLabels = getBoardLabels();
      const res = await fetch(`/api/sessions/${activeSession.id}/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notesText, boardLabels }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to end session');
        return;
      }
      const endedId = activeSession.id;
      onSessionEnded(endedId);
      setEndDialog(false);
      toast.success('Session ended! Opening report...');
      router.push(`/report/${endedId}`);
    } catch {
      toast.error('Network error ending session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {activeSession ? (
        <div className="flex items-center gap-2">
          <Badge tone={activeSession.transcription_on ? 'danger' : 'accent'} dot pulse>
            <span className="hidden sm:inline">SESSION </span>
            {formatClock(elapsedSeconds)}
          </Badge>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setEndDialog(true)}
            className="h-8 gap-1.5"
          >
            <StopCircle className="size-3.5" />
            <span className="hidden sm:inline">End Session</span>
            <span className="sm:hidden">End</span>
          </Button>
        </div>
      ) : (
        <Button
          variant="primary"
          size="sm"
          onClick={() => setStartDialog(true)}
          className="h-8 gap-1.5"
        >
          <PlayCircle className="size-3.5" />
          <span className="hidden sm:inline">Start Session</span>
          <span className="sm:hidden">Start</span>
        </Button>
      )}

      {/* Start Session Dialog */}
      <Dialog open={isStartOpen} onOpenChange={setStartDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Start a Study Session</DialogTitle>
            <DialogDescription>
              Sessions group your notes, focus timer, and optional discussion transcript into an AI
              report with flashcards.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="border-border bg-surface-2 flex items-center justify-between gap-4 rounded-lg border p-3">
              <div className="space-y-0.5">
                <p className="text-fg text-sm font-medium">Enable AI transcription</p>
                <p className="text-muted text-xs">
                  {!room.transcription_allowed
                    ? 'Disabled in Room Settings by owner.'
                    : !transcriptionCapable
                      ? 'Server transcription key (GROQ_API_KEY) is not configured.'
                      : 'Prompts each participant for consent. Records during break blocks only.'}
                </p>
              </div>
              <Switch
                checked={canEnableTranscription && withTranscription}
                onCheckedChange={setWithTranscription}
                disabled={!canEnableTranscription || loading}
                aria-label="Enable AI transcription"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setStartDialog(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleStart} disabled={loading}>
              {loading ? 'Starting...' : 'Start Session'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* End Session Confirm Dialog */}
      <Dialog open={isEndOpen} onOpenChange={setEndDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>End Study Session?</DialogTitle>
            <DialogDescription>
              This stops the active session and generates an AI summary report and flashcards from
              your transcript, notes, and whiteboard labels.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setEndDialog(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleEnd} disabled={loading}>
              {loading ? 'Generating Report...' : 'End & Generate Report'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
