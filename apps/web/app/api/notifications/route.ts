import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

export const GET = route(async () => {
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;

  const list = data ?? [];
  const unreadCount = list.filter((n) => !n.read_at).length;

  return NextResponse.json({ notifications: list, unreadCount });
});
