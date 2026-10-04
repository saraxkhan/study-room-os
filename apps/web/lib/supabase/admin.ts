import 'server-only';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';
import { serverEnv } from '@/lib/env.server';
import type { Database } from './types';

let admin: SupabaseClient<Database> | undefined;

/**
 * Service-role client. BYPASSES RLS. Only use in API routes after an explicit
 * authorization check (see lib/auth/requireMember.ts).
 */
export function createAdminClient(): SupabaseClient<Database> {
  if (!admin) {
    admin = createSupabaseClient<Database>(
      publicEnv.NEXT_PUBLIC_SUPABASE_URL,
      serverEnv.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return admin;
}
