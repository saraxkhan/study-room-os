import { describe, expect, it } from 'vitest';
import {
  buildGoogleCalendarUrl,
  expandSessionOccurrences,
  formatTimeInZone,
  formatWeeklyRRule,
  generateIcsContent,
  getLocalHourHint,
  parseWeeklyRRule,
} from '@/lib/schedule/recurrence';

describe('parseWeeklyRRule & formatWeeklyRRule', () => {
  it('parses valid weekly RRULE strings', () => {
    expect(parseWeeklyRRule('FREQ=WEEKLY;BYDAY=MO,WE')).toEqual({
      freq: 'WEEKLY',
      interval: 1,
      byDay: ['MO', 'WE'],
    });
    expect(parseWeeklyRRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=FR')).toEqual({
      freq: 'WEEKLY',
      interval: 2,
      byDay: ['FR'],
    });
    expect(parseWeeklyRRule('FREQ=DAILY')).toBeNull();
    expect(formatWeeklyRRule(['MO', 'WE'], 2)).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE');
  });
});

describe('expandSessionOccurrences across DST & timezones', () => {
  it('preserves 09:00 wall-clock in America/New_York across spring-forward DST (2026-03-08)', () => {
    // 2026-03-01 09:00 EST is 14:00 UTC.
    // 2026-03-08 is US DST spring-forward -> 2026-03-08 & 2026-03-15 09:00 EDT is 13:00 UTC.
    const startsAtIso = '2026-03-01T14:00:00.000Z';
    const rangeStart = Date.parse('2026-03-01T00:00:00.000Z');
    const rangeEnd = Date.parse('2026-03-20T00:00:00.000Z');

    const occs = expandSessionOccurrences(
      {
        startsAtIso,
        timezone: 'America/New_York',
        recurrenceRule: 'FREQ=WEEKLY;BYDAY=SU',
      },
      rangeStart,
      rangeEnd,
      10,
    );

    expect(occs.map((d) => d.toISOString())).toEqual([
      '2026-03-01T14:00:00.000Z',
      '2026-03-08T13:00:00.000Z',
      '2026-03-15T13:00:00.000Z',
    ]);
  });

  it('preserves wall-clock in Europe/London across UK BST switch (2026-03-29) and Asia/Kolkata (no DST)', () => {
    // 2026-03-22 18:00 GMT = 18:00Z; 2026-03-29 18:00 BST = 17:00Z
    const occs = expandSessionOccurrences(
      {
        startsAtIso: '2026-03-22T18:00:00.000Z',
        timezone: 'Europe/London',
        recurrenceRule: 'FREQ=WEEKLY;BYDAY=SU',
      },
      Date.parse('2026-03-22T00:00:00Z'),
      Date.parse('2026-04-05T00:00:00Z'),
    );
    expect(occs.map((d) => d.toISOString())).toEqual([
      '2026-03-22T18:00:00.000Z',
      '2026-03-29T17:00:00.000Z',
    ]);

    // Asia/Kolkata is fixed UTC+05:30: 2026-03-01T14:00Z is 7:30 PM IST
    expect(formatTimeInZone('2026-03-01T14:00:00.000Z', 'Asia/Kolkata')).toContain('7:30 PM');
  });

  it('detects late-night local hours for long-distance partners', () => {
    // 18:10 UTC = 11:40 PM in Asia/Kolkata (+5:30)
    const hint = getLocalHourHint('2026-03-01T18:10:00.000Z', 'Aditi', 'Asia/Kolkata');
    expect(hint).toBe("It's 11:40 PM for Aditi");

    // 10:00 UTC = 3:30 PM in Asia/Kolkata -> no warning
    expect(getLocalHourHint('2026-03-01T10:00:00.000Z', 'Aditi', 'Asia/Kolkata')).toBeNull();
  });
});

describe('ICS & Google Calendar export', () => {
  it('generates valid VCALENDAR with RRULE and Google Calendar link', () => {
    const ics = generateIcsContent({
      uid: 'sched-123',
      title: 'Linear Algebra',
      description: 'Weekly review',
      startsAt: new Date('2026-03-01T14:00:00.000Z'),
      durationMinutes: 90,
      recurrenceRule: 'FREQ=WEEKLY;BYDAY=SU',
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20260301T140000Z');
    expect(ics).toContain('DTEND:20260301T153000Z');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU');
    expect(ics).toContain('END:VCALENDAR');

    const gcal = buildGoogleCalendarUrl({
      title: 'Linear Algebra',
      details: 'Weekly review',
      startsAt: new Date('2026-03-01T14:00:00.000Z'),
      durationMinutes: 90,
    });
    expect(gcal).toContain('calendar.google.com/calendar/render');
    expect(gcal).toContain('20260301T140000Z%2F20260301T153000Z');
  });
});
