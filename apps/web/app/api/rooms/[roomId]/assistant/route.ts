import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { AiError, AiNotConfiguredError, generateJson } from '@/lib/ai/llm';
import { AiQuotaError, checkAndRecordAiUsage } from '@/lib/ai/costGuard';
import { rateLimit } from '@/lib/rateLimit';

export const maxDuration = 60;

const Body = z.object({
  mode: z.enum(['explain', 'quiz', 'flashcards']),
  question: z.string().trim().max(1000).optional(),
  notesText: z.string().max(12_000).optional(),
  boardLabels: z.array(z.string().max(300)).max(200).optional(),
  includeConsentedTranscript: z.boolean().default(false),
});

const AssistantResponseSchema = z.object({
  answer: z.string().min(1).max(3000),
  sources: z.array(z.string().max(300)).max(5).default([]),
  flashcards: z
    .array(
      z.object({
        topic: z.string().optional(),
        front: z.string().min(3),
        back: z.string().min(1),
      }),
    )
    .max(10)
    .default([]),
});

const ASSISTANT_PROMPT = `You are an opt-in AI study assistant inside a study room.
Rules:
- Use ONLY the provided room notes, whiteboard labels, and (if included) consented transcript as context.
- Never invent facts outside the provided context. If the answer isn't in the room material, say so clearly.
- Return ONLY a JSON object with keys:
  - answer: helpful explanation or mini-quiz in plain text
  - sources: array of 1-5 short verbatim excerpts from the provided inputs you relied on
  - flashcards: if mode is "flashcards", 3-8 atomic Q/A cards from the inputs; otherwise []
Return no prose outside JSON and no markdown fences.`;

type Ctx = { params: Promise<{ roomId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { roomId } = await params;
  const { user, admin } = await requireMember(roomId);
  const body = await parseJson(req, Body);

  await rateLimit(`assistant:${user.id}:${roomId}`, 8, 60_000);

  const notes = body.notesText?.trim() ?? '';
  const labels = (body.boardLabels ?? []).map((l) => l.trim()).filter(Boolean);

  // Strict privacy guard: only include transcript if caller opted in AND an active
  // session has transcription_on = true.
  let transcriptSnippet = '';
  if (body.includeConsentedTranscript) {
    const { data: activeSession } = await admin
      .from('sessions')
      .select('id, transcription_on')
      .eq('room_id', roomId)
      .is('ended_at', null)
      .maybeSingle();

    if (activeSession?.transcription_on) {
      const { data: segs } = await admin
        .from('transcript_segments')
        .select('text, offset_seconds')
        .eq('session_id', activeSession.id)
        .order('offset_seconds', { ascending: true })
        .limit(40);
      transcriptSnippet = (segs ?? [])
        .map((s) => s.text)
        .join('\n')
        .slice(0, 6000);
    }
  }

  if (!notes && labels.length === 0 && !transcriptSnippet) {
    throw badRequest(
      'Add some notes or whiteboard labels first so the assistant has room context.',
    );
  }

  const userPrompt = [
    `Mode: ${body.mode}`,
    body.question ? `User Request: ${body.question}` : '',
    `Room Notes:\n${notes || 'None'}`,
    `Whiteboard Labels:\n${labels.join(', ') || 'None'}`,
    transcriptSnippet ? `Consented Transcript:\n${transcriptSnippet}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    await checkAndRecordAiUsage(admin, {
      userId: user.id,
      roomId,
      charsCount: userPrompt.length,
    });

    const result = await generateJson({
      system: ASSISTANT_PROMPT,
      user: userPrompt,
      schema: AssistantResponseSchema,
      timeoutMs: 30_000,
    });

    return NextResponse.json({ ...result, aiLabel: 'AI-generated from room content' });
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      return NextResponse.json({ error: err.userMessage }, { status: 503 });
    }
    if (err instanceof AiQuotaError) {
      return NextResponse.json({ error: err.userMessage }, { status: 429 });
    }
    if (err instanceof AiError) {
      return NextResponse.json({ error: err.userMessage }, { status: 502 });
    }
    throw err;
  }
});
