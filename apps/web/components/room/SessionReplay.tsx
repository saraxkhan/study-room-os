'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, MessageSquareText, Play, Pause } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatActivityLabel } from '@/lib/activity/format';
import { cn, formatClock } from '@/lib/utils';
import type { ActivityEvent, TranscriptSegment } from '@/lib/supabase/types';

export function SessionReplay({
  roomId,
  roomName,
  sessionId,
  startedAt,
  endedAt,
  events,
  transcripts,
  speakerNames,
}: {
  roomId: string;
  roomName: string;
  sessionId: string;
  startedAt: string;
  endedAt: string | null;
  events: ActivityEvent[];
  transcripts: TranscriptSegment[];
  speakerNames: Record<string, string>;
}) {
  const startMs = new Date(startedAt).getTime();

  const totalSeconds = useMemo(() => {
    const endMs = endedAt ? new Date(endedAt).getTime() : Date.now();
    const eventMax = events.reduce(
      (max, e) => Math.max(max, Math.round((new Date(e.created_at).getTime() - startMs) / 1000)),
      0,
    );
    const transMax = transcripts.reduce((max, t) => Math.max(max, t.offset_seconds), 0);
    return Math.max(60, Math.round((endMs - startMs) / 1000), eventMax, transMax);
  }, [endedAt, events, transcripts, startMs]);

  const [cursorSeconds, setCursorSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Simple playback timer when playing
  useState(() => {
    if (typeof window === 'undefined') return;
    const id = setInterval(() => {
      setPlaying((isPlaying) => {
        if (isPlaying) {
          setCursorSeconds((prev) => (prev + 1 >= totalSeconds ? totalSeconds : prev + 1));
        }
        return isPlaying;
      });
    }, 1000);
    return () => clearInterval(id);
  });

  const timelineEvents = useMemo(
    () =>
      events.map((e) => ({
        ...e,
        offset: Math.max(0, Math.round((new Date(e.created_at).getTime() - startMs) / 1000)),
      })),
    [events, startMs],
  );

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <header className="border-border/60 bg-surface border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href={`/room/${roomId}`}>
              <Button variant="ghost" size="icon-sm" aria-label="Back to room">
                <ArrowLeft className="size-4" />
              </Button>
            </Link>
            <div>
              <p className="label-mono">{roomName}</p>
              <h1 className="text-xl font-bold tracking-tight">Session Replay</h1>
            </div>
          </div>

          <Link href={`/report/${sessionId}`}>
            <Button variant="outline" size="sm">
              <FileText className="mr-1.5 size-4" /> View Report
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Scrubber */}
        <section className="panel space-y-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Button
                variant="primary"
                size="icon"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause replay' : 'Play replay'}
              >
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
              </Button>
              <div>
                <p className="label-mono">Timeline Cursor</p>
                <p className="font-mono text-lg font-semibold">
                  {formatClock(cursorSeconds)}{' '}
                  <span className="text-muted">/ {formatClock(totalSeconds)}</span>
                </p>
              </div>
            </div>
            <Badge tone="neutral">{timelineEvents.length} events</Badge>
          </div>

          <input
            type="range"
            min={0}
            max={totalSeconds}
            value={cursorSeconds}
            onChange={(e) => setCursorSeconds(Number(e.target.value))}
            aria-label="Replay timeline scrubber"
            className="accent-accent w-full cursor-pointer"
          />
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Event Timeline */}
          <div className="panel space-y-3 p-5">
            <h2 className="label-mono">Activity Timeline</h2>
            {timelineEvents.length === 0 ? (
              <p className="text-muted text-sm">No activity events recorded for this session.</p>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {timelineEvents.map((ev) => {
                  const active = ev.offset <= cursorSeconds;
                  const actor = ev.user_id ? speakerNames[ev.user_id] : 'System';
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setCursorSeconds(ev.offset)}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                        active
                          ? 'border-accent/40 bg-accent-soft/40 text-fg'
                          : 'border-border/50 bg-surface-2 text-muted',
                      )}
                    >
                      <span>
                        {formatActivityLabel(ev.type, actor, ev.payload as Record<string, unknown>)}
                      </span>
                      <span className="shrink-0 font-mono text-[11px]">
                        {formatClock(ev.offset)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Synced Transcript */}
          <div className="panel space-y-3 p-5">
            <div className="flex items-center gap-2">
              <MessageSquareText className="text-accent size-4" />
              <h2 className="label-mono">Transcript Segments</h2>
            </div>
            {transcripts.length === 0 ? (
              <p className="text-muted text-sm">No transcript segments in this session.</p>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {transcripts.map((seg) => {
                  const active = seg.offset_seconds <= cursorSeconds;
                  const speaker = (seg.speaker_id && speakerNames[seg.speaker_id]) || 'Participant';
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setCursorSeconds(seg.offset_seconds)}
                      className={cn(
                        'flex w-full flex-col gap-1 rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                        active
                          ? 'border-cyan/40 bg-cyan-soft/30 text-fg'
                          : 'border-border/50 bg-surface-2 text-muted',
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-accent font-semibold">{speaker}</span>
                        <span className="font-mono">{formatClock(seg.offset_seconds)}</span>
                      </div>
                      <p className="text-sm">{seg.text}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
