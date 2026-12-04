import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { serverEnv } from '@/lib/env.server';
import { rateLimit } from '@/lib/rateLimit';
import { requireSessionMember } from '@/lib/auth/requireMember';

export const maxDuration = 60;

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;

  if (!serverEnv.GROQ_API_KEY) {
    return NextResponse.json({ error: 'Transcription feature not configured' }, { status: 503 });
  }

  const formData = await req.formData();
  const audioBlob = formData.get('audio') as Blob | null;

  if (!audioBlob) {
    return NextResponse.json({ error: 'No audio provided' }, { status: 400 });
  }

  if (audioBlob.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'Audio exceeds 5 MB limit' }, { status: 413 });
  }

  const { user, admin, session } = await requireSessionMember(sessionId);

  if (session.ended_at) {
    return NextResponse.json({ error: 'Session has already ended' }, { status: 400 });
  }
  if (!session.transcription_on) {
    return NextResponse.json(
      { error: 'Transcription not enabled for this session' },
      { status: 403 },
    );
  }

  // Rate limiting (max 4 requests per minute per user per session)
  await rateLimit(`transcribe:${user.id}:${sessionId}`, 4, 60 * 1000);

  const groqApiKey = serverEnv.GROQ_API_KEY;
  const model = serverEnv.TRANSCRIBE_MODEL;

  const ext = audioBlob.type.includes('mp4') ? 'mp4' : 'webm';
  const filename = `audio.${ext}`;

  const groqFormData = new FormData();
  groqFormData.append('file', audioBlob, filename);
  groqFormData.append('model', model);
  groqFormData.append('response_format', 'json');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqApiKey}`,
    },
    body: groqFormData,
  });

  if (!response.ok) {
    console.error('Groq API Error:', response.status, response.statusText);
    return NextResponse.json({ error: 'Transcription provider error' }, { status: 502 });
  }

  const result = (await response.json()) as { text?: string };
  const text = result.text?.trim() || '';

  if (text && text.length >= 3) {
    const rawOffset = Number.parseInt((formData.get('offsetSeconds') as string) || '0', 10);
    const offsetSeconds = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const { error: insertErr } = await admin.from('transcript_segments').insert({
      session_id: sessionId,
      room_id: session.room_id,
      speaker_id: user.id,
      text,
      offset_seconds: offsetSeconds,
    });
    if (insertErr) throw insertErr;
  }

  return NextResponse.json({ text });
});
