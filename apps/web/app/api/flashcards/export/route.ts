import { NextResponse } from 'next/server';
import { badRequest, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { serializeFlashcardsCsv } from '@/lib/srs/csvImport';

export const GET = route(async (req) => {
  const { searchParams } = new URL(req.url);
  const roomId = searchParams.get('roomId');
  if (!roomId || !uuid.safeParse(roomId).success) {
    throw badRequest('Valid roomId query parameter is required');
  }

  const { supabase } = await requireMember(roomId);
  const { data: cards, error } = await supabase
    .from('flashcards')
    .select('front, back, topic')
    .eq('room_id', roomId)
    .eq('approved', true)
    .order('created_at', { ascending: true });
  if (error) throw error;

  const csv = serializeFlashcardsCsv(cards ?? []);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="deck-${roomId.slice(0, 8)}.csv"`,
    },
  });
});
