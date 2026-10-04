import type { TimerPhase, TimerStatus } from '@/lib/supabase/types';

export type TimerRow = {
  phase: TimerPhase;
  status: TimerStatus;
  phase_started_at: string | null;
  phase_duration_seconds: number;
  remaining_at_pause: number | null;
  cycle: number;
};

export function remainingSeconds(t: TimerRow, serverNowMs: number): number {
  if (t.phase === 'idle' || t.status === 'stopped') return t.phase_duration_seconds;
  if (t.status === 'paused') return t.remaining_at_pause ?? t.phase_duration_seconds;
  if (!t.phase_started_at) return t.phase_duration_seconds;
  const elapsed = (serverNowMs - new Date(t.phase_started_at).getTime()) / 1000;
  return Math.max(0, Math.ceil(t.phase_duration_seconds - elapsed));
}

/** Seconds of the current phase that have elapsed (useful for focus logs). */
export function elapsedSeconds(t: TimerRow, serverNowMs: number): number {
  if (t.phase === 'idle' || t.status === 'stopped') return 0;
  return Math.max(0, t.phase_duration_seconds - remainingSeconds(t, serverNowMs));
}

/** 0..1 progress through the current phase. */
export function progress(t: TimerRow, serverNowMs: number): number {
  if (t.phase === 'idle' || t.phase_duration_seconds <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remainingSeconds(t, serverNowMs) / t.phase_duration_seconds));
}

export function isExpired(t: TimerRow, serverNowMs: number): boolean {
  return t.status === 'running' && t.phase !== 'idle' && remainingSeconds(t, serverNowMs) <= 0;
}

export type TimerAction = 'start' | 'pause' | 'resume' | 'skip' | 'reset' | 'advance';

export type RoomDurations = { focus_seconds: number; break_seconds: number };

export type TransitionResult =
  | { kind: 'noop'; reason: string }
  | {
      kind: 'update';
      next: TimerRow;
      /** set when a focus phase finished and should be credited */
      completedFocusSeconds: number;
      activity:
        | 'timer_started'
        | 'timer_paused'
        | 'timer_resumed'
        | 'timer_skipped'
        | 'phase_changed';
    };

const MIN_CREDIT_SECONDS = 60;

/**
 * Pure state machine for the server-authoritative timer. The API route loads
 * the current row, calls this, then persists `next` with an atomic
 * `update ... where cycle = current.cycle`. Keeping it pure makes the
 * idempotency rules easy to test.
 */
export function transition(
  current: TimerRow,
  action: TimerAction,
  room: RoomDurations,
  serverNowMs: number,
  expectedCycle?: number,
): TransitionResult {
  const nowIso = new Date(serverNowMs).toISOString();
  const nextPhase = (p: TimerPhase): 'focus' | 'break' => (p === 'focus' ? 'break' : 'focus');
  const durationFor = (p: 'focus' | 'break') =>
    p === 'focus' ? room.focus_seconds : room.break_seconds;

  switch (action) {
    case 'start': {
      if (current.status === 'running') return { kind: 'noop', reason: 'already running' };
      return {
        kind: 'update',
        activity: 'timer_started',
        completedFocusSeconds: 0,
        next: {
          phase: 'focus',
          status: 'running',
          phase_started_at: nowIso,
          phase_duration_seconds: room.focus_seconds,
          remaining_at_pause: null,
          cycle: current.cycle + 1,
        },
      };
    }
    case 'pause': {
      if (current.status !== 'running') return { kind: 'noop', reason: 'not running' };
      return {
        kind: 'update',
        activity: 'timer_paused',
        completedFocusSeconds: 0,
        next: {
          ...current,
          status: 'paused',
          remaining_at_pause: remainingSeconds(current, serverNowMs),
        },
      };
    }
    case 'resume': {
      if (current.status !== 'paused') return { kind: 'noop', reason: 'not paused' };
      const remaining = current.remaining_at_pause ?? current.phase_duration_seconds;
      const startedMs = serverNowMs - (current.phase_duration_seconds - remaining) * 1000;
      return {
        kind: 'update',
        activity: 'timer_resumed',
        completedFocusSeconds: 0,
        next: {
          ...current,
          status: 'running',
          phase_started_at: new Date(startedMs).toISOString(),
          remaining_at_pause: null,
        },
      };
    }
    case 'skip': {
      if (current.phase === 'idle') return { kind: 'noop', reason: 'idle' };
      const phase = nextPhase(current.phase);
      const focusElapsed = current.phase === 'focus' ? elapsedSeconds(current, serverNowMs) : 0;
      return {
        kind: 'update',
        activity: 'timer_skipped',
        completedFocusSeconds: focusElapsed >= MIN_CREDIT_SECONDS ? focusElapsed : 0,
        next: {
          phase,
          status: 'running',
          phase_started_at: nowIso,
          phase_duration_seconds: durationFor(phase),
          remaining_at_pause: null,
          cycle: current.cycle + 1,
        },
      };
    }
    case 'reset': {
      if (current.phase === 'idle' && current.status === 'stopped') {
        return { kind: 'noop', reason: 'already reset' };
      }
      return {
        kind: 'update',
        activity: 'phase_changed',
        completedFocusSeconds: 0,
        next: {
          phase: 'idle',
          status: 'stopped',
          phase_started_at: null,
          phase_duration_seconds: room.focus_seconds,
          remaining_at_pause: null,
          cycle: current.cycle + 1,
        },
      };
    }
    case 'advance': {
      if (expectedCycle === undefined || expectedCycle !== current.cycle) {
        return { kind: 'noop', reason: 'stale cycle' };
      }
      if (!isExpired(current, serverNowMs)) {
        return { kind: 'noop', reason: 'not expired' };
      }
      const phase = nextPhase(current.phase);
      // Start the next phase exactly when the previous one ended, so that
      // late callers don't shift the schedule.
      const endedAtMs =
        new Date(current.phase_started_at!).getTime() + current.phase_duration_seconds * 1000;
      return {
        kind: 'update',
        activity: 'phase_changed',
        completedFocusSeconds: current.phase === 'focus' ? current.phase_duration_seconds : 0,
        next: {
          phase,
          status: 'running',
          phase_started_at: new Date(Math.min(endedAtMs, serverNowMs)).toISOString(),
          phase_duration_seconds: durationFor(phase),
          remaining_at_pause: null,
          cycle: current.cycle + 1,
        },
      };
    }
  }
}
export function computeCaptureOffset(chunkStartServerTimeMs: number, sessionStartMs: number): number {
  return Math.floor((chunkStartServerTimeMs - sessionStartMs) / 1000);
}
