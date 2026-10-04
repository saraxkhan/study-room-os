import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';
import type { Database } from './types';

/** Per-request server client bound to the user's auth cookies (RLS applies). */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies();
  // @ts-expect-error Supabase types are overly strict on Database config - mismatch between generic Database and client
  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setAll(cookiesToSet: any[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component: cookies are read-only there.
            // The middleware refreshes the session, so this is safe to ignore.
          }
        },
      },
    },
  );
}
