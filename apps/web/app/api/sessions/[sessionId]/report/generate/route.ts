import { NextResponse } from 'next/server';
import { z } from 'zod';
import { route, unauthorized } from '@/lib/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { GoogleGenAI } from '@google/genai';
import { serverEnv } from '@/lib/env.server';

export const maxDuration = 60;

const Body = z.object({
  notesText: z.string().optional(),
  boardLabels: z.array(z.string()).optional(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`) {
    throw unauthorized('Invalid service role token');
  }

  const { sessionId } = await params;
  const admin = createAdminClient();
  const body = await parseJson(req, Body);

  try {
    const ai = new GoogleGenAI({ apiKey: serverEnv.GEMINI_API_KEY });
    const prompt = `
      You are an AI study assistant. Below are the notes and whiteboard labels from a study session.
      Please generate a comprehensive, well-structured markdown summary of what was learned.
      Include key takeaways and action items.

      Notes:
      ${body.notesText || 'No notes taken.'}

      Whiteboard Labels:
      ${(body.boardLabels || []).join(', ') || 'None'}
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const markdown = response.text;

    await admin
      .from('session_reports')
      .update({
        status: 'completed',
        summary_markdown: markdown,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId);

  } catch (error) {
    console.error('Failed to generate AI report:', error);
    await admin
      .from('session_reports')
      .update({
        status: 'failed',
        error: (error as Error).message,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId);
  }

  return NextResponse.json({ ok: true });
});

