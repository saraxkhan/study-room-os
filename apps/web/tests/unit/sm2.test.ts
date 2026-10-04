import { describe, expect, it } from 'vitest';
import { sm2, type Grade } from '@/lib/srs/sm2';

const fresh = { ease: 2.5, interval_days: 0, repetitions: 0 };
const NOW = Date.parse('2026-01-01T00:00:00Z');

describe('sm2', () => {
  it('first successful review → 1 day, second → 6 days, then × ease', () => {
    const r1 = sm2(fresh, 4, NOW);
    expect(r1).toMatchObject({ repetitions: 1, interval_days: 1 });
    const r2 = sm2(r1, 4, NOW);
    expect(r2).toMatchObject({ repetitions: 2, interval_days: 6 });
    const r3 = sm2(r2, 4, NOW);
    expect(r3.repetitions).toBe(3);
    expect(r3.interval_days).toBe(Math.round(6 * r2.ease));
  });

  it('failing grades (< 3) reset repetitions and interval', () => {
    for (const g of [0, 1, 2] as Grade[]) {
      const r = sm2({ ease: 2.5, interval_days: 40, repetitions: 5 }, g, NOW);
      expect(r).toMatchObject({ repetitions: 0, interval_days: 1 });
    }
  });

  it('ease changes per grade as in SM-2', () => {
    expect(sm2(fresh, 5, NOW).ease).toBeCloseTo(2.6);
    expect(sm2(fresh, 4, NOW).ease).toBeCloseTo(2.5);
    expect(sm2(fresh, 3, NOW).ease).toBeCloseTo(2.36);
    expect(sm2(fresh, 2, NOW).ease).toBeCloseTo(2.18);
    expect(sm2(fresh, 1, NOW).ease).toBeCloseTo(1.96);
    expect(sm2(fresh, 0, NOW).ease).toBeCloseTo(1.7);
  });

  it('ease never drops below 1.3', () => {
    let s = { ...fresh };
    for (let i = 0; i < 20; i++) s = sm2(s, 0, NOW);
    expect(s.ease).toBe(1.3);
  });

  it('due_at is interval days from now', () => {
    const r = sm2({ ease: 2.5, interval_days: 6, repetitions: 2 }, 5, NOW);
    expect(r.due_at).toBe(new Date(NOW + r.interval_days * 86_400_000).toISOString());
  });
});
