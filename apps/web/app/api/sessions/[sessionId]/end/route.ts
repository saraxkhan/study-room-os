import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';

// Spec requires `export const maxDuration = 60` for AI calls
export const maxDuration = 60;

const Body = z.object({
  notesText: z.string().optional(),
  boardLabels: z.array(z.string()).optional(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;
  const { user, admin, session } = await requireSessionMember(sessionId);
  const body = await parseJson(req, Body);

  if (session.ended_at) {
    return NextResponse.json({ error: 'Session already ended' }, { status: 400 });
  }

  const { error } = await admin
    .from('sessions')
    .update({ ended_at: new Date().toISOString() })
    .eq('id', sessionId);
  if (error) throw error;

  await admin.from('activity_events').insert({
    room_id: session.room_id,
    session_id: sessionId,
    user_id: user.id,
    type: 'session_ended',
    payload: {},
  });

  // If transcription was on, trigger AI report generation in the background.
  if (session.transcription_on) {
    await admin.from('session_reports').insert({
      session_id: sessionId,
      room_id: session.room_id,
      status: 'pending',
    });

    // In a real production app, we would enqueue a job here (e.g. Inngest / Trigger.dev).
    // For Vercel serverless, we'll kick it off in the background (not awaited).
    // The client polls / subscribes to `session_reports`.
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    fetch(`${appUrl}/api/sessions/${sessionId}/report/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify(body),
    }).catch(console.error);
  }

  return NextResponse.json({ ok: true });
});
