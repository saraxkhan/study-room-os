import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { serverEnv } from '@/lib/env.server';
import { GoogleGenAI } from '@google/genai';
import { rateLimit } from '@/lib/rateLimit';
import { requireMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;
  
  const formData = await req.formData();
  const audioBlob = formData.get('audio') as Blob | null;

  if (!audioBlob) {
    return NextResponse.json({ error: 'No audio provided' }, { status: 400 });
  }

  if (audioBlob.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'Audio exceeds 5 MB limit' }, { status: 413 });
  }

  // We don't know roomId here directly from URL, but session belongs to a room.
  // We need an admin client to fetch the session safely before doing RLS.
  // Actually, we can just use the user's client, since RLS on sessions requires them to be members.
  // Wait, let's just do it securely using admin client to get roomId, then check membership.
  // Even better: since we are in a route handler, we should fetch session via admin to get room_id
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const admin = createAdminClient();
  const { data: session } = await admin.from('sessions').select('room_id, transcription_on').eq('id', sessionId).single();
  
  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }
  if (!session.transcription_on) {
    return NextResponse.json({ error: 'Transcription not enabled for this session' }, { status: 403 });
  }

  // Check membership
  const { user } = await requireMember(session.room_id);

  // Rate limiting (max 10 requests per minute per user per session)
  const rateLimitKey = `transcribe:${user.id}:${sessionId}`;
  try {
    rateLimit(rateLimitKey, 4, 60 * 1000);
  } catch (err: unknown) {
    if ((err as { status?: number })?.status === 429) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }
    throw err;
  }

  try {
    const openaiApiKey = (serverEnv as unknown as { OPENAI_API_KEY: string }).OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    const model = (serverEnv as unknown as { TRANSCRIBE_MODEL: string }).TRANSCRIBE_MODEL || process.env.TRANSCRIBE_MODEL || 'whisper-1';

    if (!openaiApiKey) {
      throw new Error('OPENAI_API_KEY is not set');
    }

    const openAiFormData = new FormData();
    openAiFormData.append('file', audioBlob, 'audio.webm');
    openAiFormData.append('model', model);
    openAiFormData.append('response_format', 'json');

    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
      },
      body: openAiFormData,
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('OpenAI API Error:', errorData);
      throw new Error(`OpenAI API Error: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();
    const text = result.text?.trim() || '';

    if (text) {
      const offsetSeconds = parseInt(formData.get('offsetSeconds') as string || '0', 10);
      await admin.from('transcript_segments').insert({
        session_id: sessionId,
        room_id: session.room_id,
        speaker_id: user.id,
        text,
        offset_seconds: offsetSeconds,
      });
    }

    return NextResponse.json({ text });
  } catch (error) {
    console.error('Transcription failed:', error);
    return NextResponse.json({ error: 'Transcription failed' }, { status: 500 });
  }
});
