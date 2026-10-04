import { NextResponse } from 'next/server';
import { z } from 'zod';
import { route, unauthorized } from '@/lib/api';
import { createAdminClient } from '@/lib/supabase/admin';

export const maxDuration = 60;

const Body = z.object({
  notesText: z.string().optional(),
  boardLabels: z.array(z.string()).optional(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  // This route is called by our own server (via fetch), so we authenticate via service role token.
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`) {
    throw unauthorized('Invalid service role token');
  }

  const { sessionId } = await params;
  const admin = createAdminClient();

  // Parse body, but we don't have the LLM logic yet (Phase 5).
  // Just stub it for now to "failed" so the UI doesn't hang forever.
  
  await admin
    .from('session_reports')
    .update({
      status: 'failed',
      error: 'AI generation not implemented yet (Phase 5)',
      updated_at: new Date().toISOString(),
    })
    .eq('session_id', sessionId);

  return NextResponse.json({ ok: true });
});
