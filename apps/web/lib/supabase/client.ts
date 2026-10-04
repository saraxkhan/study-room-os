'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/env';
import type { Database } from './types';

let client: SupabaseClient<Database> | undefined;

/** Singleton browser client (shares one Realtime socket per tab). */
export function createClient(): SupabaseClient<Database> {
  if (!client) {
    // @ts-expect-error Supabase types are overly strict on Database config - mismatch between generic Database and client
    client = createBrowserClient<Database>(
      publicEnv.NEXT_PUBLIC_SUPABASE_URL,
      publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
  }
  return client!;
}
