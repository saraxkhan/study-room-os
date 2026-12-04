'use client';

import { useEffect, useRef, useState } from 'react';
import { Play, Pause, SkipForward, Square, Volume2, VolumeX } from 'lucide-react';
import { cn, formatClock } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';

function playPhaseChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playNote(587.33, now, 0.25); // D5
    playNote(880, now + 0.14, 0.35); // A5
    setTimeout(() => void ctx.close(), 700);
  } catch {
    // Ignore autoplay / AudioContext blocks
  }
}

export function TimerHud({ state, compact = false }: { state: RoomTimerState; compact?: boolean }) {
  const { timer, remaining, progress, pending, start, pause, resume, skip, reset } = state;
  const [chimeMuted, setChimeMuted] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!timer) return;
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = timer.phase;
    if (prev && prev !== timer.phase && timer.phase !== 'idle') {
      setAnnouncement(
        timer.phase === 'focus' ? 'Focus block started.' : 'Break started. Voice chat unlocked.',
      );
      if (!chimeMuted) {
        playPhaseChime();
      }
    }
  }, [timer, chimeMuted]);

  if (!timer) {
    return (
      <div
        className={cn(
          'panel text-muted flex items-center justify-center',
          compact ? 'h-14 px-4' : 'min-h-[140px] p-6',
        )}
      >
        Loading timer...
      </div>
    );
  }

  const isRunning = timer.status === 'running';
  const isFocus = timer.phase === 'focus';
  const isIdle = timer.phase === 'idle';

  if (compact) {
    return (
      <div className="border-border/60 bg-surface flex items-center justify-between gap-3 border-b px-3 py-2">
        <div className="sr-only" aria-live="polite">
          {announcement}
        </div>
        <div className="flex items-center gap-2.5">
          <Badge tone={isIdle ? 'neutral' : isFocus ? 'accent' : 'success'} dot pulse={isRunning}>
            {isIdle ? 'Ready' : isFocus ? 'Focus' : 'Break'}
          </Badge>
          <span className="text-fg font-mono text-lg font-semibold tracking-tight">
            {formatClock(remaining)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isIdle || (!isRunning && remaining === timer.phase_duration_seconds) ? (
            <Button
              variant="primary"
              size="sm"
              onClick={start}
              disabled={!!pending}
              className="min-h-11 px-3"
            >
              <Play className="size-4" /> Start
            </Button>
          ) : isRunning ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={pause}
              disabled={!!pending}
              className="min-h-11 px-3"
            >
              <Pause className="size-4" /> Pause
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={resume}
              disabled={!!pending}
              className="min-h-11 px-3"
            >
              <Play className="size-4" /> Resume
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={skip}
            disabled={!!pending || isIdle}
            aria-label="Skip phase"
            className="min-h-11 min-w-11"
          >
            <SkipForward className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - progress * circumference;

  return (
    <div className="panel relative flex flex-col items-center p-5 pt-7">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      <div className="absolute left-3.5 top-3.5">
        {isIdle ? (
          <Badge>Ready</Badge>
        ) : (
          <Badge
            tone={isFocus ? 'accent' : 'success'}
            dot
            pulse={isRunning}
            className={cn(isRunning && isFocus && 'shadow-[var(--shadow-glow)]')}
          >
            {isFocus ? 'Focus' : 'Break'}
          </Badge>
        )}
      </div>

      <div className="absolute right-3.5 top-3.5 flex items-center gap-1.5">
        <span className="text-muted font-mono text-[10.5px] font-medium tracking-wide">
          CYCLE <span className="text-fg">{timer.cycle}</span>
        </span>
        <button
          type="button"
          onClick={() => setChimeMuted((m) => !m)}
          className="text-muted hover:bg-surface-2 hover:text-fg rounded p-1"
          aria-label={chimeMuted ? 'Unmute phase chime' : 'Mute phase chime'}
          title={chimeMuted ? 'Unmute phase chime' : 'Mute phase chime'}
        >
          {chimeMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        </button>
      </div>

      <div className="relative mt-3 flex size-36 items-center justify-center">
        <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            className="text-surface-2"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            className={cn(
              'transition-all duration-300 ease-linear',
              isIdle ? 'text-surface-2' : isFocus ? 'text-accent' : 'text-break',
            )}
            style={{
              strokeDasharray: circumference,
              strokeDashoffset,
            }}
          />
        </svg>

        <div className="relative flex flex-col items-center">
          <span className="text-fg font-mono text-3xl font-semibold tracking-tight">
            {formatClock(remaining)}
          </span>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2">
        {isIdle || (!isRunning && remaining === timer.phase_duration_seconds) ? (
          <Button variant="primary" onClick={start} disabled={!!pending} className="w-24">
            <Play className="size-4" /> Start
          </Button>
        ) : isRunning ? (
          <Button variant="secondary" onClick={pause} disabled={!!pending} className="w-24">
            <Pause className="size-4" /> Pause
          </Button>
        ) : (
          <Button variant="primary" onClick={resume} disabled={!!pending} className="w-24">
            <Play className="size-4" /> Resume
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          onClick={skip}
          disabled={!!pending || isIdle}
          aria-label="Skip phase"
          title="Skip phase"
        >
          <SkipForward className="size-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={reset}
          disabled={!!pending || (isIdle && timer.status === 'stopped')}
          aria-label="Reset timer"
          title="Reset timer"
        >
          <Square className="size-4" />
        </Button>
      </div>
    </div>
  );
}
