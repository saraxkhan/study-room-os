import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';

type Ctx = { params: Promise<{ sessionId: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  const { sessionId } = await params;
  const { supabase } = await requireSessionMember(sessionId);

  const { data, error } = await supabase
    .from('flashcards')
    .update({ approved: true })
    .eq('session_id', sessionId)
    .eq('approved', false)
    .select('id');
  if (error) throw error;

  return NextResponse.json({ approvedCount: (data ?? []).length });
});
