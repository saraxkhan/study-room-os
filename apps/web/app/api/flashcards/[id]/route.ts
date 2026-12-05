import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, notFound, parseJson, route, uuid } from '@/lib/api';
import { requireMember } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Flashcard } from '@/lib/supabase/types';

const PatchBody = z.object({
  topic: z.string().trim().max(100).nullable().optional(),
  front: z.string().trim().min(2).max(1000).optional(),
  back: z.string().trim().min(1).max(2000).optional(),
  approved: z.boolean().optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success) throw badRequest('Invalid flashcard id');

  const admin = createAdminClient();
  const { data: card } = await admin
    .from('flashcards')
    .select('id, room_id')
    .eq('id', id)
    .maybeSingle();
  if (!card) throw notFound('Flashcard not found');

  const { supabase } = await requireMember(card.room_id);
  const body = await parseJson(req, PatchBody);

  const updates: Partial<Flashcard> = {};
  if (body.topic !== undefined) updates.topic = body.topic;
  if (body.front !== undefined) updates.front = body.front;
  if (body.back !== undefined) updates.back = body.back;
  if (body.approved !== undefined) updates.approved = body.approved;

  if (Object.keys(updates).length === 0) {
    throw badRequest('No fields to update');
  }

  const { data: updated, error } = await supabase
    .from('flashcards')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;

  return NextResponse.json(updated);
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  if (!uuid.safeParse(id).success) throw badRequest('Invalid flashcard id');

  const admin = createAdminClient();
  const { data: card } = await admin
    .from('flashcards')
    .select('id, room_id')
    .eq('id', id)
    .maybeSingle();
  if (!card) throw notFound('Flashcard not found');

  const { supabase } = await requireMember(card.room_id);
  const { error } = await supabase.from('flashcards').delete().eq('id', id);
  if (error) throw error;

  return NextResponse.json({ ok: true });
});
