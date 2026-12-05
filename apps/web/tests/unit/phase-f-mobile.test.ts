import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import {
  filterOutQueuedCards,
  type OfflineDueCard,
  type QueuedReview,
} from '@/lib/srs/offlineQueue';
import { parseDeepLinkPath } from '@/lib/mobile/capacitor';

describe('Phase F — PWA Manifest, Offline Queue & Deep Links', () => {
  it('returns valid standalone PWA manifest with shortcuts and icons', () => {
    const m = manifest();
    expect(m.name).toBe('Study Room OS');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/dashboard');
    expect(m.icons?.some((i) => i.purpose === 'maskable')).toBe(true);
    expect(m.shortcuts).toHaveLength(2);
  });

  it('filters out offline-reviewed cards so cached decks never repeat graded items', () => {
    const cached: OfflineDueCard[] = [
      {
        card_id: 'c1',
        room_id: 'r1',
        topic: 'Bio',
        front: 'Q1',
        back: 'A1',
        ease: 2.5,
        interval_days: 0,
        repetitions: 0,
      },
      {
        card_id: 'c2',
        room_id: 'r1',
        topic: 'Bio',
        front: 'Q2',
        back: 'A2',
        ease: 2.5,
        interval_days: 0,
        repetitions: 0,
      },
    ];
    const pending: QueuedReview[] = [
      { reviewId: 'rev-1', cardId: 'c1', grade: 4, createdAt: 1000 },
    ];

    const remaining = filterOutQueuedCards(cached, pending);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.card_id).toBe('c2');
  });

  it('parses https universal links and custom scheme room deep links safely', () => {
    expect(parseDeepLinkPath('https://studyroom.app/r/physics-101')).toBe('/r/physics-101');
    expect(parseDeepLinkPath('https://studyroom.app/f/tok_123')).toBe('/f/tok_123');
    expect(parseDeepLinkPath('studyroomos://r/math-club')).toBe('/r/math-club');
    expect(parseDeepLinkPath('not-a-url')).toBeNull();
  });
});
