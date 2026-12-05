import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { deduplicateCards, parseFlashcardImport } from '@/lib/srs/csvImport';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  roomId: uuid,
  content: z.string().min(1).max(500_000),
});

export const POST = route(async (req) => {
  const body = await parseJson(req, Body);
  const { user, supabase } = await requireMember(body.roomId);
  await rateLimit(`fc_import:${user.id}`, 10, 60_000);

  const { cards, skippedInvalid } = parseFlashcardImport(body.content);
  if (cards.length === 0) {
    throw badRequest('No valid flashcards found in CSV/TSV');
  }
  if (cards.length > 500) {
    throw badRequest('Maximum 500 cards per import');
  }

  const { data: existing } = await supabase
    .from('flashcards')
    .select('front, back')
    .eq('room_id', body.roomId);

  const { unique, duplicateCount } = deduplicateCards(cards, existing ?? []);

  if (unique.length > 0) {
    const rows = unique.map((c) => ({
      room_id: body.roomId,
      topic: c.topic ?? null,
      front: c.front,
      back: c.back,
      approved: true,
      created_by: user.id,
    }));
    const { error } = await supabase.from('flashcards').insert(rows);
    if (error) throw error;
  }

  return NextResponse.json(
    {
      imported: unique.length,
      duplicatesSkipped: duplicateCount,
      invalidSkipped: skippedInvalid,
    },
    { status: 201 },
  );
});
