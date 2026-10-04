import { NextResponse } from 'next/server';
import { z } from 'zod';
import { route, parseJson, unauthorized } from '@/lib/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { GoogleGenAI } from '@google/genai';
import { serverEnv } from '@/lib/env.server';
import { ReportSchema, type ReportResult } from '@/lib/ai/schema';
import type { ReportStatus } from '@/lib/supabase/types';
import { REPORT_PROMPT } from '@/lib/ai/prompts';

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
    const ai = new GoogleGenAI({ apiKey: (serverEnv as unknown as { GEMINI_API_KEY: string }).GEMINI_API_KEY || process.env.GEMINI_API_KEY! });
    const userPrompt = `
      Inputs:
      Notes: ${body.notesText || 'No notes taken.'}
      Whiteboard Labels: ${(body.boardLabels || []).join(', ') || 'None'}
    `;

    const modelName = (serverEnv as unknown as { AI_MODEL: string }).AI_MODEL || process.env.AI_MODEL;
    if (!modelName) {
      throw new Error('AI_MODEL environment variable is not set');
    }

    const generate = async (retryError?: string) => {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            REPORT_PROMPT,
            userPrompt,
            ...(retryError ? [`You previously failed with this validation error. Fix your JSON:\n${retryError}`] : [])
          ],
          config: {
            responseMimeType: 'application/json',
          }
        });
        return response.text;
      } catch (err: any) {
        if (err?.status === 404 || err?.message?.includes('404') || err?.message?.includes('not found')) {
          throw new Error('AI Model deprecated or not found (404)');
        }
        throw err;
      }
    };

    let resultJson: string | undefined = '';
    let parsed: ReportResult;

    try {
      resultJson = await generate();
      const raw = JSON.parse(resultJson!.replace(/^```json/m, '').replace(/```$/m, '').trim());
      parsed = ReportSchema.parse(raw);
    } catch (err) {
      if ((err as Error).message === 'AI Model deprecated or not found (404)') {
        throw err;
      }
      console.warn('First AI generation failed validation. Retrying...', err);
      // Retry once
      resultJson = await generate((err as Error).message);
      const raw = JSON.parse(resultJson!.replace(/^```json/m, '').replace(/```$/m, '').trim());
      parsed = ReportSchema.parse(raw);
    }

    // Insert flashcards
    if (parsed.flashcards.length > 0) {
      const { data: sessionData } = await admin.from('sessions').select('room_id').eq('id', sessionId).single();
      if (sessionData) {
        const cardsToInsert = parsed.flashcards.map(fc => ({
          room_id: sessionData.room_id,
          session_id: sessionId,
          topic: fc.topic,
          front: fc.front,
          back: fc.back,
        }));
        await admin.from('flashcards').insert(cardsToInsert);
      }
    }

    await admin
      .from('session_reports')
      .update({
        status: 'completed' as unknown as ReportStatus,
        summary: parsed.summary,
        key_concepts: parsed.key_concepts,
        action_items: parsed.action_items,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId);

  } catch (error) {
    console.error('Failed to generate AI report:', error);
    await admin
      .from('session_reports')
      .update({
        status: 'failed' as unknown as ReportStatus,
        error: (error as Error).message,
        updated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId);
  }

  return NextResponse.json({ ok: true });
});

