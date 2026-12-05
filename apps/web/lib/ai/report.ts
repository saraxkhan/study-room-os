import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as Y from 'yjs';
import type { Database, SessionReport } from '@/lib/supabase/types';
import { REPORT_PROMPT } from './prompts';
import { ReportSchema } from './schema';
import { AiError, AiNotConfiguredError, ChunkSummarySchema, generateJson } from './llm';
import { checkAndRecordAiUsage } from './costGuard';
import { deduplicateCards } from '@/lib/srs/csvImport';

const MAX_TRANSCRIPT_CHARS = 24_000;
const CHUNK_CHAR_SIZE = 14_000;
const MAX_CHUNKS = 4;
const MAX_NOTES_CHARS = 10_000;
const MAX_BOARD_CHARS = 4_000;

const CHUNK_SUMMARY_PROMPT = `You summarize one segment of a study group transcript.
Produce ONLY a JSON object with keys: summary (string, 2-4 sentences) and key_points (array of concise bullet strings).
Use only facts present in the transcript. Return no prose and no markdown fences.`;

export const EMPTY_SESSION_SUMMARY =
  'Nothing to summarize — no transcript, notes, or whiteboard content was recorded during this session.';

export type ReportGenerationInputs = {
  notesText?: string;
  boardLabels?: string[];
};

export type TranscriptSegmentRow = {
  id: number;
  speaker_id: string | null;
  text: string;
  offset_seconds: number;
};

function formatOffset(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatTranscriptSegments(
  segments: TranscriptSegmentRow[],
  speakerNames: Map<string, string>,
): string {
  return segments
    .filter((seg) => seg.text.trim().length > 0)
    .map((seg) => {
      const name = (seg.speaker_id && speakerNames.get(seg.speaker_id)) || 'Participant';
      return `[${formatOffset(seg.offset_seconds)}] ${name}: ${seg.text.trim()}`;
    })
    .join('\n');
}

function decodeByteaHex(value: string): Uint8Array | null {
  const hex = value.startsWith('\\x') ? value.slice(2) : value;
  if (!hex || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return null;
  return new Uint8Array(Buffer.from(hex, 'hex'));
}

function extractXmlText(node: unknown): string {
  if (node instanceof Y.XmlText) {
    return node.toString();
  }
  if (node instanceof Y.XmlElement || node instanceof Y.XmlFragment) {
    const parts: string[] = [];
    node.forEach((child) => {
      const text = extractXmlText(child);
      if (text) parts.push(text);
    });
    return parts.join(node instanceof Y.XmlFragment ? '\n' : '');
  }
  return '';
}

async function extractNotesTextFromYjs(
  admin: SupabaseClient<Database>,
  roomId: string,
): Promise<string> {
  try {
    const { data } = await admin
      .from('room_documents')
      .select('state')
      .eq('room_id', roomId)
      .eq('name', 'notes')
      .maybeSingle();
    if (!data?.state) return '';
    const bytes = decodeByteaHex(data.state);
    if (!bytes) return '';
    const doc = new Y.Doc();
    Y.applyUpdate(doc, bytes);
    const fragment = doc.getXmlFragment('default');
    return extractXmlText(fragment).trim();
  } catch {
    return '';
  }
}

export function buildReportPromptInputs(params: {
  transcriptText: string;
  notesText: string;
  boardLabels: string[];
}): { hasInput: boolean; transcript: string; notes: string; board: string } {
  const transcript = params.transcriptText.trim();
  const notes = params.notesText.trim().slice(0, MAX_NOTES_CHARS);
  const cleanedLabels = params.boardLabels.map((l) => l.trim()).filter(Boolean);
  const board = cleanedLabels.join(', ').slice(0, MAX_BOARD_CHARS);

  const hasInput = transcript.length > 0 || notes.length > 0 || cleanedLabels.length > 0;
  return { hasInput, transcript, notes, board };
}

async function prepareTranscriptForPrompt(transcript: string): Promise<string> {
  if (!transcript) return 'No audio transcript recorded.';
  if (transcript.length <= MAX_TRANSCRIPT_CHARS) return transcript;

  // Map-reduce long transcripts across bounded chunks to fit model & time budgets.
  const chunks: string[] = [];
  for (let i = 0; i < transcript.length && chunks.length < MAX_CHUNKS; i += CHUNK_CHAR_SIZE) {
    chunks.push(transcript.slice(i, i + CHUNK_CHAR_SIZE));
  }

  const summaries: string[] = [];
  for (let idx = 0; idx < chunks.length; idx++) {
    const chunk = chunks[idx]!;
    const res = await generateJson({
      system: CHUNK_SUMMARY_PROMPT,
      user: `Transcript segment ${idx + 1}/${chunks.length}:\n${chunk}`,
      schema: ChunkSummarySchema,
      timeoutMs: 12_000,
    });
    const points = res.key_points.length > 0 ? `\nKey points: ${res.key_points.join('; ')}` : '';
    summaries.push(`Part ${idx + 1}: ${res.summary}${points}`);
  }

  return `[Condensed from a longer transcript]\n${summaries.join('\n\n')}`;
}

export type GenerateReportOutcome =
  | { outcome: 'not_found' }
  | { outcome: 'conflict'; report: SessionReport | null }
  | { outcome: 'ready'; report: SessionReport; flashcardsCount: number }
  | { outcome: 'failed'; error: string; isNotConfigured: boolean };

/**
 * Idempotently generates (or retries) the AI report for a session.
 * Uses an atomic `pending|failed -> processing` DB update as a lock.
 */
export async function generateReportForSession(
  admin: SupabaseClient<Database>,
  sessionId: string,
  inputs?: ReportGenerationInputs,
): Promise<GenerateReportOutcome> {
  const { data: session, error: sessionErr } = await admin
    .from('sessions')
    .select('id, room_id, started_by, transcription_on')
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionErr) throw sessionErr;
  if (!session) return { outcome: 'not_found' };

  // Ensure a report row exists (safe under concurrent calls).
  const { error: upsertErr } = await admin.from('session_reports').upsert(
    {
      session_id: sessionId,
      room_id: session.room_id,
      status: 'pending',
    },
    { onConflict: 'session_id', ignoreDuplicates: true },
  );
  if (upsertErr) throw upsertErr;

  // Atomic lock: transition only from pending or failed -> processing.
  const { data: locked, error: lockErr } = await admin
    .from('session_reports')
    .update({
      status: 'processing',
      error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('session_id', sessionId)
    .in('status', ['pending', 'failed'])
    .select('*')
    .maybeSingle();

  if (lockErr) throw lockErr;

  if (!locked) {
    const { data: existing } = await admin
      .from('session_reports')
      .select('*')
      .eq('session_id', sessionId)
      .maybeSingle();
    return { outcome: 'conflict', report: existing ?? null };
  }

  try {
    // Load transcript segments with speaker display names (never emails).
    const { data: segments, error: segErr } = await admin
      .from('transcript_segments')
      .select('id, speaker_id, text, offset_seconds')
      .eq('session_id', sessionId)
      .order('offset_seconds', { ascending: true })
      .order('id', { ascending: true });
    if (segErr) throw segErr;

    const speakerIds = Array.from(
      new Set((segments ?? []).map((s) => s.speaker_id).filter((id): id is string => Boolean(id))),
    );
    const speakerNames = new Map<string, string>();
    if (speakerIds.length > 0) {
      const { data: profiles } = await admin
        .from('profiles')
        .select('id, display_name')
        .in('id', speakerIds);
      for (const p of profiles ?? []) {
        speakerNames.set(p.id, p.display_name);
      }
    }

    const transcriptText = formatTranscriptSegments(segments ?? [], speakerNames);
    const notesText =
      inputs?.notesText !== undefined
        ? inputs.notesText
        : await extractNotesTextFromYjs(admin, session.room_id);
    const boardLabels = inputs?.boardLabels ?? [];

    const prepared = buildReportPromptInputs({ transcriptText, notesText, boardLabels });

    if (!prepared.hasInput) {
      const { data: readyEmpty, error: updateEmptyErr } = await admin
        .from('session_reports')
        .update({
          status: 'ready',
          summary: EMPTY_SESSION_SUMMARY,
          key_concepts: [],
          action_items: [],
          error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('session_id', sessionId)
        .select('*')
        .single();
      if (updateEmptyErr) throw updateEmptyErr;
      return { outcome: 'ready', report: readyEmpty, flashcardsCount: 0 };
    }

    const transcriptSection = await prepareTranscriptForPrompt(prepared.transcript);
    const userPrompt = [
      'Inputs:',
      `1) Discussion Transcript:\n${transcriptSection}`,
      `2) Shared Notes:\n${prepared.notes || 'No notes taken.'}`,
      `3) Whiteboard Labels:\n${prepared.board || 'None'}`,
    ].join('\n\n');

    // Enforce daily AI caps per user and per room when possible
    if (session.started_by) {
      await checkAndRecordAiUsage(admin, {
        userId: session.started_by,
        roomId: session.room_id,
        charsCount: userPrompt.length,
      });
    }

    const parsed = await generateJson({
      system: REPORT_PROMPT,
      user: userPrompt,
      schema: ReportSchema,
      timeoutMs: 40_000,
    });

    let flashcardsCount = 0;
    if (parsed.flashcards.length > 0) {
      // Idempotency guard: only insert if no flashcards exist for this session yet.
      const [{ count }, { data: roomCfg }, { data: existingCards }] = await Promise.all([
        admin
          .from('flashcards')
          .select('id', { count: 'exact', head: true })
          .eq('session_id', sessionId),
        admin.from('rooms').select('require_card_approval').eq('id', session.room_id).maybeSingle(),
        admin.from('flashcards').select('front, back').eq('room_id', session.room_id),
      ]);

      if ((count ?? 0) === 0) {
        const { unique } = deduplicateCards(
          parsed.flashcards.map((fc) => ({
            topic: fc.topic ?? null,
            front: fc.front,
            back: fc.back,
          })),
          existingCards ?? [],
        );
        const approved = !(roomCfg?.require_card_approval ?? false);
        if (unique.length > 0) {
          const rows = unique.map((fc) => ({
            room_id: session.room_id,
            session_id: sessionId,
            topic: fc.topic ?? null,
            front: fc.front,
            back: fc.back,
            approved,
          }));
          const { error: cardErr } = await admin.from('flashcards').insert(rows);
          if (cardErr) throw cardErr;
          flashcardsCount = rows.length;
        }
      }
    }

    const { data: readyReport, error: readyErr } = await admin
      .from('session_reports')
      .update({
        status: 'ready',
        summary: parsed.summary,
        key_concepts: parsed.key_concepts,
        action_items: parsed.action_items,
        error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
      .select('*')
      .single();
    if (readyErr) throw readyErr;

    return { outcome: 'ready', report: readyReport, flashcardsCount };
  } catch (err) {
    const isNotConfigured = err instanceof AiNotConfiguredError;
    const safeMessage =
      err instanceof AiError
        ? err.userMessage
        : 'Failed to generate AI report. Please try retrying.';
    console.error('[report] generation failed for session', sessionId, err);

    await admin
      .from('session_reports')
      .update({
        status: 'failed',
        error: safeMessage,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId);

    return { outcome: 'failed', error: safeMessage, isNotConfigured };
  }
}
