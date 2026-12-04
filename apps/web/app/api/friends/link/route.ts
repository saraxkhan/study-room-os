import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

export const POST = route(async () => {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from('friend_links')
    .insert({ user_id: user.id })
    .select('token, expires_at')
    .single();
  if (error) throw error;

  return NextResponse.json(data, { status: 201 });
});
