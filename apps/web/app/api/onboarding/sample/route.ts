import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';

const DEMO_CARDS = [
  {
    topic: 'Spaced Repetition',
    front: 'What does SM-2 adjust after each flashcard rating?',
    back: 'Ease factor, interval in days, repetition count, and next due timestamp.',
  },
  {
    topic: 'Focus Methods',
    front: 'Why are breaks paired with 25-minute Pomodoro blocks?',
    back: 'Short recovery breaks prevent cognitive fatigue and sustain attention across longer sessions.',
  },
  {
    topic: 'Active Recall',
    front: 'Why is self-testing stronger than re-reading notes?',
    back: 'Retrieving answers from memory strengthens neural retrieval pathways.',
  },
];

export const POST = route(async () => {
  const { user } = await requireUser();
  const admin = createAdminClient();

  const { data: room, error } = await admin
    .from('rooms')
    .insert({
      name: 'Demo Study Room',
      owner_id: user.id,
      visibility: 'private',
      emoji: '✨',
      banner_color: '#6366f1',
      require_card_approval: false,
    })
    .select('*')
    .single();
  if (error) throw error;

  await admin.from('flashcards').insert(
    DEMO_CARDS.map((c) => ({
      room_id: room.id,
      topic: c.topic,
      front: c.front,
      back: c.back,
      approved: true,
      created_by: user.id,
    })),
  );

  await admin.from('profiles').update({ onboarding_completed: true }).eq('id', user.id);

  return NextResponse.json({ room }, { status: 201 });
});
