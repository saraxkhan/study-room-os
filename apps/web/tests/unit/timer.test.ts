import { describe, expect, it } from 'vitest';
import {
  isExpired,
  progress,
  remainingSeconds,
  transition,
  computeCaptureOffset,
  type TimerRow,
} from '@/lib/timer/compute';

describe('computeCaptureOffset', () => {
  it('computes offset correctly with skewed clock', () => {
    const sessionStart = 100000;
    const chunkStartServerTime = 105000;
    
    // The client's clock might be skewed, but we pass the resolved server time
    // which has already been offset.
    expect(computeCaptureOffset(chunkStartServerTime, sessionStart)).toBe(5);
  });
});

const T0 = Date.parse('2026-01-01T10:00:00.000Z');
const room = { focus_seconds: 1500, break_seconds: 300 };

const idle: TimerRow = {
  phase: 'idle',
  status: 'stopped',
  phase_started_at: null,
  phase_duration_seconds: 1500,
  remaining_at_pause: null,
  cycle: 0,
};

const running = (startedMs: number, overrides: Partial<TimerRow> = {}): TimerRow => ({
  phase: 'focus',
  status: 'running',
  phase_started_at: new Date(startedMs).toISOString(),
  phase_duration_seconds: 1500,
  remaining_at_pause: null,
  cycle: 1,
  ...overrides,
});

describe('remainingSeconds', () => {
  it('returns full duration when idle', () => {
    expect(remainingSeconds(idle, T0)).toBe(1500);
  });
  it('counts down while running', () => {
    expect(remainingSeconds(running(T0), T0)).toBe(1500);
    expect(remainingSeconds(running(T0), T0 + 1000)).toBe(1499);
    expect(remainingSeconds(running(T0), T0 + 600_000)).toBe(900);
  });
  it('rounds partial seconds up', () => {
    expect(remainingSeconds(running(T0), T0 + 400)).toBe(1500);
    expect(remainingSeconds(running(T0), T0 + 1001)).toBe(1499);
  });
  it('never goes negative once expired', () => {
    expect(remainingSeconds(running(T0), T0 + 2_000_000)).toBe(0);
  });
  it('freezes at remaining_at_pause when paused', () => {
    const paused = running(T0, { status: 'paused', remaining_at_pause: 742 });
    expect(remainingSeconds(paused, T0 + 9_999_999)).toBe(742);
  });
  it('progress goes 0 → 1', () => {
    expect(progress(running(T0), T0)).toBe(0);
    expect(progress(running(T0), T0 + 750_000)).toBeCloseTo(0.5);
    expect(progress(running(T0), T0 + 5_000_000)).toBe(1);
  });
});

describe('transition', () => {
  it('start begins a focus phase and bumps cycle', () => {
    const r = transition(idle, 'start', room, T0);
    expect(r.kind).toBe('update');
    if (r.kind !== 'update') return;
    expect(r.next).toMatchObject({ phase: 'focus', status: 'running', cycle: 1 });
    expect(r.next.phase_started_at).toBe(new Date(T0).toISOString());
  });

  it('pause then resume preserves remaining time exactly', () => {
    const t = running(T0);
    const paused = transition(t, 'pause', room, T0 + 100_000);
    if (paused.kind !== 'update') throw new Error('expected update');
    expect(paused.next.remaining_at_pause).toBe(1400);
    // much later...
    const resumed = transition(paused.next, 'resume', room, T0 + 5_000_000);
    if (resumed.kind !== 'update') throw new Error('expected update');
    expect(remainingSeconds(resumed.next, T0 + 5_000_000)).toBe(1400);
    expect(remainingSeconds(resumed.next, T0 + 5_010_000)).toBe(1390);
    // pause/resume do not change the cycle
    expect(resumed.next.cycle).toBe(t.cycle);
  });

  it('skip from focus goes to break and credits focus only after >= 60s', () => {
    const early = transition(running(T0), 'skip', room, T0 + 30_000);
    if (early.kind !== 'update') throw new Error();
    expect(early.next.phase).toBe('break');
    expect(early.next.phase_duration_seconds).toBe(300);
    expect(early.completedFocusSeconds).toBe(0);

    const later = transition(running(T0), 'skip', room, T0 + 120_000);
    if (later.kind !== 'update') throw new Error();
    expect(later.completedFocusSeconds).toBe(120);
  });

  it('reset returns to idle', () => {
    const r = transition(running(T0), 'reset', room, T0 + 1000);
    if (r.kind !== 'update') throw new Error();
    expect(r.next).toMatchObject({ phase: 'idle', status: 'stopped', cycle: 2 });
  });

  describe('advance (idempotent auto-advance)', () => {
    const t = running(T0, { cycle: 7 });
    const after = T0 + 1500_000 + 200;

    it('no-ops before the phase has expired by server time', () => {
      expect(transition(t, 'advance', room, T0 + 1499_000, 7)).toMatchObject({ kind: 'noop' });
      expect(isExpired(t, T0 + 1499_000)).toBe(false);
    });

    it('no-ops without or with a stale expectedCycle', () => {
      expect(transition(t, 'advance', room, after)).toMatchObject({ kind: 'noop' });
      expect(transition(t, 'advance', room, after, 6)).toMatchObject({ kind: 'noop' });
    });

    it('advances exactly once across several racing clients', () => {
      let row = t;
      let updates = 0;
      // Three clients all saw cycle 7 hit zero and call advance.
      for (const delay of [0, 15, 40]) {
        const r = transition(row, 'advance', room, after + delay, 7);
        if (r.kind === 'update') {
          updates++;
          row = r.next;
        }
      }
      expect(updates).toBe(1);
      expect(row).toMatchObject({ phase: 'break', cycle: 8, phase_duration_seconds: 300 });
    });

    it('credits the full focus duration and anchors the next phase to the end time', () => {
      const r = transition(t, 'advance', room, T0 + 1500_000 + 3000, 7);
      if (r.kind !== 'update') throw new Error();
      expect(r.completedFocusSeconds).toBe(1500);
      expect(r.next.phase_started_at).toBe(new Date(T0 + 1500_000).toISOString());
    });

    it('break → focus credits nothing', () => {
      const brk = running(T0, { phase: 'break', phase_duration_seconds: 300, cycle: 3 });
      const r = transition(brk, 'advance', room, T0 + 301_000, 3);
      if (r.kind !== 'update') throw new Error();
      expect(r.next.phase).toBe('focus');
      expect(r.completedFocusSeconds).toBe(0);
    });
  });
});
