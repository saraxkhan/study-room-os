import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';

export const GET = route(async () => {
  const { user, supabase } = await requireUser();

  const { data: profile } = await supabase
    .from('profiles')
    .select('leaderboard_opt_in')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile?.leaderboard_opt_in) {
    return NextResponse.json({ optedIn: false, entries: [] });
  }

  const { data: entries, error } = await supabase.rpc('get_friends_weekly_leaderboard');
  if (error) throw error;

  return NextResponse.json({
    optedIn: true,
    entries: entries ?? [],
  });
});
