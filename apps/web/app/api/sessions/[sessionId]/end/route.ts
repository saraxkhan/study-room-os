import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';
import { generateReportForSession } from '@/lib/ai/report';

export const maxDuration = 60;

const Body = z.object({
  notesText: z.string().max(100_000).optional(),
  boardLabels: z.array(z.string().max(500)).max(500).optional(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;
  const { user, admin, session } = await requireSessionMember(sessionId);
  const body = await parseJson(req, Body);

  if (session.ended_at) {
    return NextResponse.json({ error: 'Session already ended' }, { status: 400 });
  }

  // Atomic end check to avoid duplicate end events under concurrent requests.
  const notesSnapshot = body.notesText?.trim() ? body.notesText.trim().slice(0, 100_000) : null;
  const { data: ended, error } = await admin
    .from('sessions')
    .update({
      ended_at: new Date().toISOString(),
      ...(notesSnapshot ? { notes_snapshot: notesSnapshot } : {}),
    })
    .eq('id', sessionId)
    .is('ended_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!ended) {
    return NextResponse.json({ error: 'Session already ended' }, { status: 400 });
  }

  await admin.from('activity_events').insert({
    room_id: session.room_id,
    session_id: sessionId,
    user_id: user.id,
    type: 'session_ended',
    payload: {},
  });

  // Await report generation directly inside /end (no self-fetch with service key).
  // Runs for every ended session; if inputs are empty, creates a ready empty-state report.
  const reportResult = await generateReportForSession(admin, sessionId, body);

  return NextResponse.json({
    ok: true,
    reportStatus:
      reportResult.outcome === 'ready'
        ? 'ready'
        : reportResult.outcome === 'failed'
          ? 'failed'
          : reportResult.outcome === 'conflict'
            ? (reportResult.report?.status ?? 'processing')
            : 'pending',
  });
});
