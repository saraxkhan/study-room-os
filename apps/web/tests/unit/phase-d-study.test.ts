import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    AI_DAILY_USER_CAP: 40,
    AI_DAILY_ROOM_CAP: 120,
  },
}));

import {
  deduplicateCards,
  parseFlashcardImport,
  serializeFlashcardsCsv,
} from '@/lib/srs/csvImport';
import { isLeechCard, LEECH_FAILURE_THRESHOLD, sm2Scheduler } from '@/lib/srs/scheduler';
import { computeStudyAnalytics } from '@/lib/analytics/studyAnalytics';
import { AiQuotaError, checkAndRecordAiUsage } from '@/lib/ai/costGuard';
import { QuizSchema } from '@/lib/ai/quizSchema';

describe('Phase D — Flashcard import, deduplication & CSV export', () => {
  it('parses a 200-card CSV and rejects invalid rows', () => {
    const header = 'front,back,topic';
    const rows = Array.from(
      { length: 200 },
      (_, i) => `"Question ${i}, detail",Answer ${i},Biology`,
    );
    rows.push('X,Missing front too short,Biology');
    const parsed = parseFlashcardImport([header, ...rows].join('\n'));

    expect(parsed.cards).toHaveLength(200);
    expect(parsed.skippedInvalid).toBe(1);
    expect(parsed.cards[0]).toEqual({
      front: 'Question 0, detail',
      back: 'Answer 0',
      topic: 'Biology',
    });
  });

  it('parses Anki TSV exports with comment lines', () => {
    const tsv = [
      '#separator:tab',
      '#html:false',
      'What is ATP?\tAdenosine triphosphate\tBiochem',
      'What is DNA?\tDeoxyribonucleic acid\tGenetics',
    ].join('\n');

    const parsed = parseFlashcardImport(tsv);
    expect(parsed.cards).toHaveLength(2);
    expect(parsed.cards[1]?.topic).toBe('Genetics');
  });

  it('skips exact and near-duplicate flashcards against existing cards', () => {
    const existing = [{ front: 'What is the powerhouse of the cell?', back: 'Mitochondria' }];
    const incoming = [
      { front: 'What is the powerhouse of the cell?!', back: 'Mitochondrion', topic: 'Bio' },
      { front: 'What does RNA polymerase catalyze?', back: 'Transcription of RNA', topic: 'Bio' },
      {
        front: 'What does RNA polymerase catalyze?',
        back: 'Duplicate in same batch',
        topic: 'Bio',
      },
    ];

    const { unique, duplicateCount } = deduplicateCards(incoming, existing);
    expect(unique).toHaveLength(1);
    expect(unique[0]?.front).toBe('What does RNA polymerase catalyze?');
    expect(duplicateCount).toBe(2);
  });

  it('round-trips CSV serialization cleanly', () => {
    const original = [{ front: 'Comma, test "quote"', back: 'Line\nBreak', topic: 'Testing' }];
    const csv = serializeFlashcardsCsv(original);
    expect(csv).toContain('"Comma, test ""quote"""');
  });
});

describe('Phase D — Pluggable SRS scheduler & leech detection', () => {
  it('detects leech cards at >= 8 failed reviews', () => {
    expect(isLeechCard(LEECH_FAILURE_THRESHOLD - 1)).toBe(false);
    expect(isLeechCard(LEECH_FAILURE_THRESHOLD)).toBe(true);
    expect(isLeechCard(12)).toBe(true);
  });

  it('delegates SM-2 scheduling consistently', () => {
    const now = Date.UTC(2026, 11, 5, 12, 0, 0);
    const res = sm2Scheduler.schedule({ ease: 2.5, interval_days: 0, repetitions: 0 }, 5, now);
    expect(sm2Scheduler.id).toBe('sm2');
    expect(res.interval_days).toBe(1);
    expect(res.repetitions).toBe(1);
  });
});

describe('Phase D — Study analytics calculations', () => {
  it('computes topic mastery, daily retention, hourly focus, and session lengths', () => {
    const analytics = computeStudyAnalytics({
      cards: [
        { id: 'c1', topic: 'Bio' },
        { id: 'c2', topic: 'Bio' },
        { id: 'c3', topic: null },
      ],
      progress: [
        { card_id: 'c1', repetitions: 3 },
        { card_id: 'c2', repetitions: 1 },
      ],
      reviews: [
        { grade: 4, reviewed_at: '2026-12-04T10:00:00Z' },
        { grade: 1, reviewed_at: '2026-12-04T11:00:00Z' },
        { grade: 5, reviewed_at: '2026-12-05T10:00:00Z' },
      ],
      focusLogs: [{ created_at: '2026-12-05T14:20:00Z', focus_seconds: 1500 }],
      sessions: [{ started_at: '2026-12-05T14:00:00Z', ended_at: '2026-12-05T14:50:00Z' }],
    });

    expect(analytics.topics[0]).toEqual({ topic: 'Bio', total: 2, mastered: 1 });
    expect(analytics.retentionCurve).toEqual([
      { day: '2026-12-04', total: 2, passed: 1, rate: 50 },
      { day: '2026-12-05', total: 1, passed: 1, rate: 100 },
    ]);
    expect(analytics.hourlyFocusMinutes[14]).toBe(25);
    expect(analytics.recentSessionMinutes[0]?.minutes).toBe(50);
  });
});

describe('Phase D — AI cost guard & Quiz schema validation', () => {
  it('trips AiQuotaError gracefully when daily cap is reached', async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    const fakeAdmin = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { calls_count: 9999, chars_count: 50000 },
                error: null,
              }),
            }),
          }),
        }),
        upsert: upsertMock,
      }),
    };

    await expect(
      checkAndRecordAiUsage(fakeAdmin as never, { userId: 'u1', roomId: 'r1', charsCount: 100 }),
    ).rejects.toBeInstanceOf(AiQuotaError);
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it('validates generated quiz payloads strictly', () => {
    const valid = QuizSchema.safeParse({
      title: 'Cell Biology Check',
      questions: [
        {
          id: 'q1',
          kind: 'mcq',
          prompt: 'Which organelle produces ATP?',
          options: ['Nucleus', 'Mitochondria', 'Golgi', 'Lysosome'],
          correctAnswer: 'Mitochondria',
          explanation: 'Mitochondria carry out oxidative phosphorylation.',
        },
      ],
    });
    expect(valid.success).toBe(true);

    const invalid = QuizSchema.safeParse({ title: 'X', questions: [] });
    expect(invalid.success).toBe(false);
  });
});
