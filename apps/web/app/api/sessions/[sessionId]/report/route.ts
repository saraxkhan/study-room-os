import { NextResponse } from 'next/server';
import { z } from 'zod';
import { notFound, parseJson, route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';
import { generateReportForSession } from '@/lib/ai/report';
import { rateLimit } from '@/lib/rateLimit';

export const maxDuration = 60;

const RetryBody = z.object({
  notesText: z.string().max(100_000).optional(),
  boardLabels: z.array(z.string().max(500)).max(500).optional(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { sessionId } = await params;
  const { supabase } = await requireSessionMember(sessionId);

  const [{ data: report, error: reportErr }, { data: flashcards, error: cardsErr }] =
    await Promise.all([
      supabase.from('session_reports').select('*').eq('session_id', sessionId).maybeSingle(),
      supabase
        .from('flashcards')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true }),
    ]);

  if (reportErr) throw reportErr;
  if (cardsErr) throw cardsErr;
  if (!report) throw notFound('Report not found');

  return NextResponse.json({ report, flashcards: flashcards ?? [] });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;
  const { user, admin } = await requireSessionMember(sessionId);
  const body = await parseJson(req, RetryBody);

  await rateLimit(`report_retry:${user.id}:${sessionId}`, 5, 60_000);

  const result = await generateReportForSession(admin, sessionId, body);
  if (result.outcome === 'not_found') {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  if (result.outcome === 'conflict') {
    return NextResponse.json(
      { error: 'Report is already processing or ready', status: result.report?.status },
      { status: 409 },
    );
  }
  if (result.outcome === 'failed') {
    return NextResponse.json(
      { error: result.error },
      { status: result.isNotConfigured ? 503 : 500 },
    );
  }

  const { data: flashcards } = await admin
    .from('flashcards')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true });

  return NextResponse.json({
    report: result.report,
    flashcards: flashcards ?? [],
  });
});
