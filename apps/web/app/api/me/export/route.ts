import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

export const GET = route(async () => {
  const { user, supabase } = await requireUser();

  const [profile, memberships, focusLogs, cardProgress, messages, rsvps, friendships] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('room_members').select('room_id, role, joined_at').eq('user_id', user.id),
      supabase.from('focus_logs').select('*').eq('user_id', user.id),
      supabase.from('card_progress').select('*').eq('user_id', user.id),
      supabase.from('room_messages').select('*').eq('user_id', user.id),
      supabase.from('scheduled_session_rsvps').select('*').eq('user_id', user.id),
      supabase
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    user: { id: user.id, email: user.email ?? null, isAnonymous: Boolean(user.is_anonymous) },
    profile: profile.data ?? null,
    memberships: memberships.data ?? [],
    focusLogs: focusLogs.data ?? [],
    cardProgress: cardProgress.data ?? [],
    messages: messages.data ?? [],
    scheduledRsvps: rsvps.data ?? [],
    friendships: friendships.data ?? [],
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="study-room-os-export-${user.id.slice(0, 8)}.json"`,
    },
  });
});
