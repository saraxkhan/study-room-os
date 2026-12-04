import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    SUPABASE_SERVICE_ROLE_KEY: 'test',
    VAPID_SUBJECT: 'mailto:test@example.com',
  },
}));

import { computeDuoStreak, computeStreaksWithFreezes } from '@/lib/streaks';
import { isValidTimezone, validateHandle, validateRoomName } from '@/lib/safety/moderation';
import { isInQuietHours } from '@/lib/push/sendPush';

describe('Streaks 2.0 (freezes & duo streak)', () => {
  const NOW = Date.parse('2026-03-10T15:00:00Z');

  it('uses 1 banked freeze to bridge a single missed day', () => {
    // Studied Mar 7, missed Mar 8, studied Mar 9 & Mar 10
    const days = ['2026-03-07', '2026-03-09', '2026-03-10'];
    expect(computeStreaksWithFreezes(days, 0, NOW)).toMatchObject({
      current: 2,
      freezesUsed: 0,
    });
    expect(computeStreaksWithFreezes(days, 1, NOW)).toMatchObject({
      current: 3,
      freezesUsed: 1,
    });
  });

  it('earns up to 2 freezes at 7-day milestones', () => {
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(NOW - i * 86_400_000);
      return d.toISOString().slice(0, 10);
    });
    const res = computeStreaksWithFreezes(days, 0, NOW);
    expect(res.current).toBe(14);
    expect(res.freezesEarned).toBe(2);
  });

  it('computes shared duo streak for days both partners studied', () => {
    const a = ['2026-03-08', '2026-03-09', '2026-03-10'];
    const b = ['2026-03-09', '2026-03-10'];
    expect(computeDuoStreak(a, b, NOW)).toEqual({ current: 2, longest: 2 });
  });
});

describe('Safety & moderation validation', () => {
  it('validates handles and rejects reserved or abusive names', () => {
    expect(validateHandle('@Sara_12')).toEqual({ ok: true, handle: 'sara_12' });
    expect(validateHandle('admin').ok).toBe(false);
    expect(validateHandle('ab').ok).toBe(false);
    expect(validateHandle('bad word!').ok).toBe(false);
  });

  it('validates room names and IANA timezones', () => {
    expect(validateRoomName('  Calculus II  ')).toEqual({ ok: true, name: 'Calculus II' });
    expect(validateRoomName('').ok).toBe(false);
    expect(isValidTimezone('Asia/Kolkata')).toBe(true);
    expect(isValidTimezone('Mars/Olympus')).toBe(false);
  });
});

describe('Quiet hours check', () => {
  it('handles overnight quiet hours wrapping midnight', () => {
    // 2026-03-01T18:30Z = 00:00 in Asia/Kolkata -> inside 22..07
    const midnightIst = new Date('2026-03-01T18:30:00Z');
    expect(isInQuietHours(22, 7, 'Asia/Kolkata', midnightIst)).toBe(true);
    // 2026-03-01T08:00Z = 13:30 in Asia/Kolkata -> outside 22..07
    const noonIst = new Date('2026-03-01T08:00:00Z');
    expect(isInQuietHours(22, 7, 'Asia/Kolkata', noonIst)).toBe(false);
  });
});
