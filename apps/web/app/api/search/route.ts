import { NextResponse } from 'next/server';
import { badRequest, route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

export const GET = route(async (req) => {
  const { supabase } = await requireUser();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim() ?? '';
  if (q.length < 2) {
    throw badRequest('Search query must be at least 2 characters');
  }

  const { data, error } = await supabase.rpc('search_study_content', {
    p_query: q,
    p_limit: 25,
  });
  if (error) throw error;

  return NextResponse.json({ results: data ?? [] });
});
