/**
 * Pure time-zone & weekly RRULE recurrence helpers (DST-safe via Intl.DateTimeFormat).
 */

export type WeekdayCode = 'SU' | 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA';

const WEEKDAY_MAP: Record<WeekdayCode, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

const WEEKDAY_CODES: WeekdayCode[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export type ParsedWeeklyRule = {
  freq: 'WEEKLY';
  interval: number;
  byDay: WeekdayCode[];
};

const RRULE_RE = /^FREQ=WEEKLY(?:;INTERVAL=(\d+))?(?:;BYDAY=([A-Z,]+))?$/;

/**
 * Parses a weekly RRULE subset: `FREQ=WEEKLY[;INTERVAL=n][;BYDAY=MO,WE]`.
 */
export function parseWeeklyRRule(rule: string | null | undefined): ParsedWeeklyRule | null {
  if (!rule) return null;
  const normalized = rule.trim().toUpperCase();
  const match = normalized.match(RRULE_RE);
  if (!match) return null;

  const interval = match[1] ? Math.max(1, Math.min(52, Number.parseInt(match[1], 10))) : 1;
  const byDayRaw = match[2] ? match[2].split(',').filter(Boolean) : [];
  const byDay: WeekdayCode[] = [];
  for (const d of byDayRaw) {
    if (d in WEEKDAY_MAP) byDay.push(d as WeekdayCode);
    else return null;
  }

  return { freq: 'WEEKLY', interval, byDay };
}

export function formatWeeklyRRule(byDay: WeekdayCode[], interval = 1): string {
  const unique = Array.from(new Set(byDay)).filter((d) => d in WEEKDAY_MAP);
  const parts = ['FREQ=WEEKLY'];
  if (interval > 1) parts.push(`INTERVAL=${interval}`);
  if (unique.length > 0) parts.push(`BYDAY=${unique.join(',')}`);
  return parts.join(';');
}

type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

function getLocalParts(utcMs: number, timeZone: string): LocalParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const num = (type: string) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
  const wdStr = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year: num('year'),
    month: num('month'),
    day: num('day'),
    hour: num('hour') % 24,
    minute: num('minute'),
    second: num('second'),
    weekday: wdMap[wdStr] ?? 0,
  };
}

/**
 * Resolves a wall-clock date/time in `timeZone` back to a UTC timestamp (DST-aware).
 */
export function zonedWallClockToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): number {
  const targetUtcApprox = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = targetUtcApprox;
  for (let i = 0; i < 3; i++) {
    const p = getLocalParts(guess, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = targetUtcApprox - asUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

/**
 * Expands occurrences of a scheduled session between `[rangeStartMs, rangeEndMs]`
 * preserving wall-clock time in the creator's `timezone` across DST transitions.
 */
export function expandSessionOccurrences(
  params: {
    startsAtIso: string;
    timezone: string;
    recurrenceRule: string | null;
  },
  rangeStartMs: number,
  rangeEndMs: number,
  maxCount = 25,
): Date[] {
  const startMs = Date.parse(params.startsAtIso);
  if (!Number.isFinite(startMs)) return [];

  const parsed = parseWeeklyRRule(params.recurrenceRule);
  if (!parsed) {
    return startMs >= rangeStartMs && startMs <= rangeEndMs ? [new Date(startMs)] : [];
  }

  const origin = getLocalParts(startMs, params.timezone);
  const targetDays =
    parsed.byDay.length > 0
      ? new Set(parsed.byDay.map((d) => WEEKDAY_MAP[d]))
      : new Set([origin.weekday]);

  const out: Date[] = [];
  const DAY_MS = 86_400_000;

  // Iterate calendar days from origin in the creator's timezone
  const originDayUtc = Date.UTC(origin.year, origin.month - 1, origin.day);
  const endDayLimit = Math.ceil((rangeEndMs - startMs) / DAY_MS) + 14;

  for (
    let dayOffset = 0;
    dayOffset <= Math.max(0, endDayLimit) && out.length < maxCount;
    dayOffset++
  ) {
    const calDate = new Date(originDayUtc + dayOffset * DAY_MS);
    const y = calDate.getUTCFullYear();
    const m = calDate.getUTCMonth() + 1;
    const d = calDate.getUTCDate();
    const dow = calDate.getUTCDay();

    if (!targetDays.has(dow)) continue;

    // Week index relative to origin week (Sunday-aligned)
    const originWeekStart = originDayUtc - origin.weekday * DAY_MS;
    const currentWeekStart = calDate.getTime() - dow * DAY_MS;
    const weeksElapsed = Math.round((currentWeekStart - originWeekStart) / (7 * DAY_MS));
    if (weeksElapsed < 0 || weeksElapsed % parsed.interval !== 0) continue;

    const occMs = zonedWallClockToUtcMs(
      y,
      m,
      d,
      origin.hour,
      origin.minute,
      origin.second,
      params.timezone,
    );
    if (occMs < startMs) continue;
    if (occMs > rangeEndMs) break;
    if (occMs >= rangeStartMs) {
      out.push(new Date(occMs));
    }
  }

  return out;
}

export function formatTimeInZone(isoOrDate: string | Date, timeZone: string): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

/**
 * Returns a gentle late-night/early-morning hint (e.g. "It's 11:40 PM for Aditi")
 * if a scheduled time falls between 22:00 and 06:59 in a participant's local timezone.
 */
export function getLocalHourHint(
  isoOrDate: string | Date,
  participantName: string,
  timeZone: string,
): string | null {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const parts = getLocalParts(date.getTime(), timeZone);
  if (parts.hour >= 22 || parts.hour < 7) {
    const clock = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
    return `It's ${clock} for ${participantName}`;
  }
  return null;
}

function formatIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function generateIcsContent(event: {
  uid: string;
  title: string;
  description: string;
  startsAt: Date;
  durationMinutes: number;
  recurrenceRule?: string | null;
  url?: string;
}): string {
  const dtEnd = new Date(event.startsAt.getTime() + event.durationMinutes * 60_000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Study Room OS//Scheduling//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.uid}@studyroomos.app`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(event.startsAt)}`,
    `DTEND:${formatIcsUtc(dtEnd)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
  ];

  if (event.url) {
    lines.push(`URL:${event.url}`);
  }
  const parsed = parseWeeklyRRule(event.recurrenceRule);
  if (parsed) {
    lines.push(`RRULE:${formatWeeklyRRule(parsed.byDay, parsed.interval)}`);
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function buildGoogleCalendarUrl(event: {
  title: string;
  details: string;
  startsAt: Date;
  durationMinutes: number;
  location?: string;
}): string {
  const dtEnd = new Date(event.startsAt.getTime() + event.durationMinutes * 60_000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${formatIcsUtc(event.startsAt)}/${formatIcsUtc(dtEnd)}`,
    details: event.details,
  });
  if (event.location) params.set('location', event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export { WEEKDAY_CODES };
