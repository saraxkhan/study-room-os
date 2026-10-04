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
    rateLimit(rateLimitKey, 10, 60 * 1000);
  } catch (err: unknown) {
    if ((err as { status?: number })?.status === 429) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
    }
    throw err;
  }

  try {
    // @ts-expect-error env types might not have GEMINI_API_KEY
    const ai = new GoogleGenAI({ apiKey: serverEnv.GEMINI_API_KEY || process.env.GEMINI_API_KEY! });
    
    // Convert Blob to Base64 (Never written to disk)
    const arrayBuffer = await audioBlob.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString('base64');
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        'Transcribe the following audio segment exactly. Do not add commentary or formatting. If it is silence or unintelligible, output nothing.',
        {
          inlineData: {
            mimeType: audioBlob.type || 'audio/webm',
            data: base64Audio,
          }
        }
      ]
    });

    const text = response.text?.trim() || '';
    return NextResponse.json({ text });
  } catch (error) {
    console.error('Transcription failed:', error);
    return NextResponse.json({ error: 'Transcription failed' }, { status: 500 });
  }
});
