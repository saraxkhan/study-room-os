import type { SupabaseClient } from '@supabase/supabase-js';

export type AuthedUser = { id: string };

/**
 * Validates a Supabase access token and checks room membership.
 * Throws on failure so Hocuspocus rejects the connection.
 */
export async function authenticate(
  supabase: SupabaseClient,
  token: string,
  roomId: string,
): Promise<AuthedUser> {
  if (!token) throw new Error('unauthorized');
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) throw new Error('unauthorized');

  const { data, error: memberError } = await supabase
    .from('room_members')
    .select('user_id')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (memberError) throw new Error('membership lookup failed');
  if (!data) throw new Error('forbidden');
  return { id: user.id };
}
