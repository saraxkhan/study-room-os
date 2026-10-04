import 'server-only';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database, RoomMember } from '@/lib/supabase/types';
import { forbidden, unauthorized, uuid, badRequest } from '@/lib/api';

export type AuthContext = {
  user: User;
  supabase: SupabaseClient<Database>;
};

export type MemberContext = AuthContext & {
  admin: SupabaseClient<Database>;
  role: RoomMember['role'];
};

/** Reads the user from the Supabase session cookie or throws 401. */
export async function requireUser(): Promise<AuthContext> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw unauthorized();
  return { user, supabase };
}

/**
 * Ensures the current user is a member of `roomId`. Returns the user-scoped
 * client (RLS) and the admin client (service role) for privileged writes.
 */
export async function requireMember(roomId: string): Promise<MemberContext> {
  if (!uuid.safeParse(roomId).success) throw badRequest('Invalid room id');
  const { user, supabase } = await requireUser();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('room_members')
    .select('role')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw forbidden('You are not a member of this room');
  return { user, supabase, admin, role: data.role };
}

/** Same as requireMember but resolves the room from a session id. */
export async function requireSessionMember(sessionId: string) {
  if (!uuid.safeParse(sessionId).success) throw badRequest('Invalid session id');
  const admin = createAdminClient();
  const { data: session, error } = await admin
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle();
  if (error) throw error;
  if (!session) throw forbidden('Session not found');
  const ctx = await requireMember(session.room_id);
  return { ...ctx, session };
}
