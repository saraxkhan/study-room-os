import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import fixture from '../fixtures/session-transcript.json';

const mockGenerateJson = vi.fn();

vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    GEMINI_API_KEY: 'test-gemini',
    AI_MODEL: 'gemini-2.5-flash',
    TRANSCRIBE_MODEL: 'whisper-large-v3-turbo',
    AI_DAILY_USER_CAP: 40,
    AI_DAILY_ROOM_CAP: 120,
  },
}));

vi.mock('@/lib/ai/llm', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/llm')>('@/lib/ai/llm');
  return {
    ...actual,
    generateJson: (...args: unknown[]) => mockGenerateJson(...args),
  };
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue(undefined),
}));

// Stateful in-memory Supabase admin mock for report pipeline tests
type ReportRow = {
  session_id: string;
  room_id: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  summary: string | null;
  key_concepts: unknown[];
  action_items: unknown[];
  error: string | null;
  updated_at: string;
};

let reportRow: ReportRow | null = null;
let insertedFlashcards: Array<Record<string, unknown>> = [];
let sessionEndedAt: string | null = null;
let segmentsToReturn = fixture.segments;
let notesDocHex = '';

function createFakeAdmin() {
  return {
    from: (table: string) => {
      if (table === 'sessions') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: fixture.sessionId,
                  room_id: fixture.roomId,
                  transcription_on: true,
                  ended_at: sessionEndedAt,
                },
                error: null,
              }),
            }),
          }),
          update: (vals: { ended_at: string }) => ({
            eq: () => ({
              is: () => ({
                select: () => ({
                  maybeSingle: async () => {
                    if (sessionEndedAt) return { data: null, error: null };
                    sessionEndedAt = vals.ended_at;
                    return { data: { id: fixture.sessionId }, error: null };
                  },
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'session_reports') {
        return {
          upsert: async (vals: { session_id: string; room_id: string; status: 'pending' }) => {
            if (!reportRow) {
              reportRow = {
                session_id: vals.session_id,
                room_id: vals.room_id,
                status: vals.status,
                summary: null,
                key_concepts: [],
                action_items: [],
                error: null,
                updated_at: new Date().toISOString(),
              };
            }
            return { data: reportRow, error: null };
          },
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: reportRow, error: null }),
            }),
          }),
          update: (vals: Partial<ReportRow>) => ({
            eq: () => ({
              in: (_col: string, statuses: string[]) => ({
                select: () => ({
                  maybeSingle: async () => {
                    if (!reportRow || !statuses.includes(reportRow.status)) {
                      return { data: null, error: null };
                    }
                    reportRow = { ...reportRow, ...vals };
                    return { data: reportRow, error: null };
                  },
                }),
              }),
              select: () => ({
                single: async () => {
                  reportRow = { ...reportRow!, ...vals };
                  return { data: reportRow, error: null };
                },
              }),
              then: (resolve: (val: unknown) => void) => {
                if (reportRow) reportRow = { ...reportRow, ...vals };
                resolve({ data: reportRow, error: null });
              },
            }),
          }),
        };
      }

      if (table === 'transcript_segments') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: async () => ({ data: segmentsToReturn, error: null }),
              }),
            }),
          }),
        };
      }

      if (table === 'profiles') {
        return {
          select: () => ({
            in: async () => ({ data: fixture.profiles, error: null }),
          }),
        };
      }

      if (table === 'room_documents') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: notesDocHex ? { state: notesDocHex } : null,
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      if (table === 'flashcards') {
        return {
          select: (_cols: string, opts?: { count?: string; head?: boolean }) => ({
            eq: () => {
              const res = opts?.head
                ? { count: insertedFlashcards.length, error: null }
                : { data: insertedFlashcards, error: null };
              return {
                order: async () => ({ data: insertedFlashcards, error: null }),
                then: (resolve: (val: unknown) => void) => resolve(res),
              };
            },
          }),
          insert: async (rows: Array<Record<string, unknown>>) => {
            insertedFlashcards.push(...rows);
            return { data: rows, error: null };
          },
        };
      }

      if (table === 'rooms') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { require_card_approval: false },
                error: null,
              }),
            }),
          }),
        };
      }

      if (table === 'ai_usage_daily') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { calls_count: 0, chars_count: 0 },
                  error: null,
                }),
              }),
            }),
          }),
          upsert: async () => ({ data: null, error: null }),
        };
      }

      if (table === 'activity_events') {
        return {
          insert: async () => ({ data: null, error: null }),
        };
      }

      return {};
    },
  };
}

let fakeAdmin = createFakeAdmin();

vi.mock('@/lib/auth/requireMember', () => ({
  requireSessionMember: vi.fn().mockImplementation(async () => ({
    user: { id: fixture.profiles[0]!.id },
    admin: fakeAdmin,
    supabase: fakeAdmin,
    role: 'owner',
    session: {
      id: fixture.sessionId,
      room_id: fixture.roomId,
      transcription_on: true,
      ended_at: sessionEndedAt,
    },
  })),
}));

import { generateReportForSession } from '@/lib/ai/report';
import { AiModelNotFoundError } from '@/lib/ai/llm';
import { POST as endSession } from '@/app/api/sessions/[sessionId]/end/route';
import { POST as retryReport } from '@/app/api/sessions/[sessionId]/report/route';

describe('Report generation pipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reportRow = null;
    insertedFlashcards = [];
    sessionEndedAt = null;
    segmentsToReturn = fixture.segments;
    notesDocHex = '';
    fakeAdmin = createFakeAdmin();
  });

  it('includes transcript segments with speaker display names, inserts flashcards, and sets status to ready', async () => {
    mockGenerateJson.mockResolvedValueOnce({
      summary: 'Sara and Aditi compared CRDTs and Operational Transformation for Yjs sync.',
      key_concepts: [
        { name: 'CRDT', definition: 'Conflict-free replicated data type.', related: ['Yjs'] },
      ],
      action_items: [{ text: 'Write unit tests for Yjs bytea encoding before Friday.' }],
      flashcards: [
        {
          topic: 'Distributed Systems',
          front: 'Why do CRDTs converge without a central lock server?',
          back: 'Updates are commutative and associative.',
        },
      ],
    });

    const outcome = await generateReportForSession(fakeAdmin as never, fixture.sessionId, {
      notesText: fixture.notesText,
      boardLabels: fixture.boardLabels,
    });

    expect(outcome.outcome).toBe('ready');
    expect(reportRow?.status).toBe('ready');
    expect(reportRow?.summary).toContain('CRDTs');
    expect(insertedFlashcards).toHaveLength(1);
    expect(insertedFlashcards[0]).toMatchObject({
      room_id: fixture.roomId,
      session_id: fixture.sessionId,
      front: 'Why do CRDTs converge without a central lock server?',
    });

    // Verify transcript + speaker display names were passed into the LLM prompt
    const llmCall = mockGenerateJson.mock.calls[0]![0] as { user: string };
    expect(llmCall.user).toContain('[00:12] Sara:');
    expect(llmCall.user).toContain('[00:45] Aditi:');
    expect(llmCall.user).toContain('CRDTs converge without a central lock server');
    expect(llmCall.user).toContain(fixture.notesText);
    expect(llmCall.user).toContain('CRDT vs OT');
  });

  it('produces a ready empty-state report without calling LLM when session has no inputs', async () => {
    segmentsToReturn = [];
    const outcome = await generateReportForSession(fakeAdmin as never, fixture.sessionId, {
      notesText: '',
      boardLabels: [],
    });

    expect(outcome.outcome).toBe('ready');
    expect(mockGenerateJson).not.toHaveBeenCalled();
    expect(reportRow?.status).toBe('ready');
    expect(reportRow?.summary).toContain('Nothing to summarize');
  });

  it('returns 409 conflict when report is already ready or processing', async () => {
    reportRow = {
      session_id: fixture.sessionId,
      room_id: fixture.roomId,
      status: 'ready',
      summary: 'Already done',
      key_concepts: [],
      action_items: [],
      error: null,
      updated_at: new Date().toISOString(),
    };

    const req = new NextRequest(`http://localhost/api/sessions/${fixture.sessionId}/report`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const res = await retryReport(req, {
      params: Promise.resolve({ sessionId: fixture.sessionId }),
    });
    expect(res.status).toBe(409);
  });

  it('marks report as failed on LLM 404 and succeeds on retry', async () => {
    mockGenerateJson.mockRejectedValueOnce(new AiModelNotFoundError('missing-model'));

    const endReq = new NextRequest(`http://localhost/api/sessions/${fixture.sessionId}/end`, {
      method: 'POST',
      body: JSON.stringify({ notesText: 'CRDT notes' }),
    });
    const endRes = await endSession(endReq, {
      params: Promise.resolve({ sessionId: fixture.sessionId }),
    });
    const endJson = await endRes.json();

    expect(endRes.status).toBe(200);
    expect(endJson).toEqual({ ok: true, reportStatus: 'failed' });
    expect(reportRow?.status).toBe('failed');
    expect(reportRow?.error).toContain('AI model');

    // Now retry and succeed
    mockGenerateJson.mockResolvedValueOnce({
      summary: 'Recovered report summary.',
      key_concepts: [],
      action_items: [],
      flashcards: [],
    });

    const retryReq = new NextRequest(`http://localhost/api/sessions/${fixture.sessionId}/report`, {
      method: 'POST',
      body: JSON.stringify({ notesText: 'CRDT notes' }),
    });
    const retryRes = await retryReport(retryReq, {
      params: Promise.resolve({ sessionId: fixture.sessionId }),
    });
    expect(retryRes.status).toBe(200);
    expect(reportRow?.status).toBe('ready');
    expect(reportRow?.summary).toBe('Recovered report summary.');
  });
});
