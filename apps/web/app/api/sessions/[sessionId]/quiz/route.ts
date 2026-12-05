import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';
import { AiError, AiNotConfiguredError, generateJson } from '@/lib/ai/llm';
import { AiQuotaError, checkAndRecordAiUsage } from '@/lib/ai/costGuard';
import { QuizSchema } from '@/lib/ai/quizSchema';
import { rateLimit } from '@/lib/rateLimit';

export const maxDuration = 60;

const QUIZ_PROMPT = `You are a study quiz generator.
Given a study session report summary, key concepts, and notes, produce ONLY a JSON object with keys: title (string) and questions (array of 5-8 items).
Each question has: id (string like "q1"), kind ("mcq" or "short"), prompt (string), options (4 choices for mcq, empty array for short), correctAnswer (must match one option exactly for mcq), explanation (1 sentence).
Base every question strictly on the provided material. Return no prose and no markdown fences.`;

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  const { sessionId } = await params;
  const { user, admin, session } = await requireSessionMember(sessionId);

  await rateLimit(`quiz:${user.id}:${sessionId}`, 6, 60_000);

  const [{ data: report }, { data: cards }] = await Promise.all([
    admin.from('session_reports').select('*').eq('session_id', sessionId).maybeSingle(),
    admin.from('flashcards').select('front, back, topic').eq('session_id', sessionId).limit(25),
  ]);

  const contextParts: string[] = [];
  if (report?.summary) contextParts.push(`Summary: ${report.summary}`);
  if (Array.isArray(report?.key_concepts) && report.key_concepts.length > 0) {
    contextParts.push(`Key Concepts: ${JSON.stringify(report.key_concepts)}`);
  }
  if (session.notes_snapshot) {
    contextParts.push(`Notes: ${session.notes_snapshot.slice(0, 6000)}`);
  }
  if (cards && cards.length > 0) {
    contextParts.push(`Flashcards:\n${cards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join('\n')}`);
  }

  if (contextParts.length === 0) {
    return NextResponse.json(
      { error: 'Not enough session material to generate a quiz yet' },
      { status: 400 },
    );
  }

  const userPrompt = contextParts.join('\n\n');

  try {
    await checkAndRecordAiUsage(admin, {
      userId: user.id,
      roomId: session.room_id,
      charsCount: userPrompt.length,
    });

    const quiz = await generateJson({
      system: QUIZ_PROMPT,
      user: userPrompt,
      schema: QuizSchema,
      timeoutMs: 35_000,
    });
    return NextResponse.json(quiz);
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
