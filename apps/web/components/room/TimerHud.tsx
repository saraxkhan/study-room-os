'use client';

import { Play, Pause, SkipForward, Square } from 'lucide-react';
import { cn, formatClock } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';

export function TimerHud({ state }: { state: RoomTimerState }) {
  const { timer, remaining, progress, pending, start, pause, resume, skip, reset } = state;

  if (!timer) {
    return (
      <div className="panel text-muted flex min-h-[140px] items-center justify-center p-6">
        Loading timer...
      </div>
    );
  }

  const isRunning = timer.status === 'running';
  const isFocus = timer.phase === 'focus';
  const isIdle = timer.phase === 'idle';

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - progress * circumference;

  return (
    <div className="panel relative flex flex-col items-center p-6 pt-7">
      <div className="absolute left-4 top-4">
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

      <div className="text-muted absolute right-4 top-4 text-[10.5px] font-medium tracking-wide">
        CYCLE <span className="text-fg">{timer.cycle}</span>
      </div>

      <div className="relative mt-2 flex size-36 items-center justify-center">
        {/* Background track */}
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

      <div className="mt-6 flex items-center gap-2">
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
          title="Skip phase"
        >
          <SkipForward className="size-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={reset}
          disabled={!!pending || (isIdle && timer.status === 'stopped')}
          title="Reset timer"
        >
          <Square className="size-4" />
        </Button>
      </div>
    </div>
  );
}
