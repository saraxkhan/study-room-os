import { describe, it, expect } from 'vitest';
import { aggregateRoomStats } from '@/lib/rooms/stats';
import { parseInviteSlug } from '@/lib/rooms/parseInviteCode';
import { formatActivityLabel } from '@/lib/activity/format';
import { computeStudySummary } from '@/lib/study/sessionSummary';

describe('aggregateRoomStats', () => {
  it('sums total focus seconds and sorts top contributors descending', () => {
    const names = new Map([
      ['u1', 'Sara'],
      ['u2', 'Aditi'],
    ]);
    const stats = aggregateRoomStats(
      [
        { user_id: 'u1', focus_seconds: 900 },
        { user_id: 'u2', focus_seconds: 1500 },
        { user_id: 'u1', focus_seconds: 1200 },
      ],
      3,
      names,
    );

    expect(stats.totalFocusSeconds).toBe(3600);
    expect(stats.sessionsCount).toBe(3);
    expect(stats.topContributors).toEqual([
      { user_id: 'u1', display_name: 'Sara', focus_seconds: 2100 },
      { user_id: 'u2', display_name: 'Aditi', focus_seconds: 1500 },
    ]);
  });
});

describe('parseInviteSlug', () => {
  it('parses raw slugs, relative paths, and full URLs', () => {
    expect(parseInviteSlug('abcd1234efgh5678')).toBe('abcd1234efgh5678');
    expect(parseInviteSlug('/r/abcd1234efgh5678')).toBe('abcd1234efgh5678');
    expect(parseInviteSlug('https://studyroom.app/r/abcd1234efgh5678?ref=1')).toBe(
      'abcd1234efgh5678',
    );
    expect(parseInviteSlug('https://evil.com/login')).toBeNull();
    expect(parseInviteSlug('   ')).toBeNull();
  });
});

describe('formatActivityLabel', () => {
  it('formats all activity types cleanly with actor names', () => {
    expect(formatActivityLabel('joined', 'Sara')).toBe('Sara joined the room');
    expect(formatActivityLabel('note_edited', 'Aditi')).toBe('Aditi edited shared notes');
    expect(formatActivityLabel('board_edited', 'Aditi')).toBe('Aditi drew on the whiteboard');
    expect(formatActivityLabel('session_started', 'Sara', { transcription: true })).toContain(
      'transcription enabled',
    );
    expect(formatActivityLabel('phase_changed', null, { to: 'break' })).toBe(
      'Phase switched to break',
    );
  });
});

describe('computeStudySummary', () => {
  it('computes good+ percentage accurately', () => {
    expect(computeStudySummary([])).toEqual({ total: 0, goodPlusCount: 0, goodPlusPercent: 0 });
    expect(
      computeStudySummary([
        { cardId: '1', grade: 4 },
        { cardId: '2', grade: 5 },
        { cardId: '3', grade: 3 },
        { cardId: '4', grade: 1 },
      ]),
    ).toEqual({ total: 4, goodPlusCount: 3, goodPlusPercent: 75 });
  });
});
