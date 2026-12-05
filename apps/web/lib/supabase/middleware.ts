import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { Database } from './types';

const PROTECTED = [
  /^\/dashboard/,
  /^\/room\//,
  /^\/study/,
  /^\/report\//,
  /^\/settings/,
  /^\/analytics/,
];

/** Refreshes the auth session cookie on every request and guards private routes. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    // Env not configured yet: let pages render their own setup error.
    return response;
  }

  const supabase = createServerClient<Database>(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setAll(cookiesToSet: any[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  let user = null;
  try {
    // IMPORTANT: getUser() revalidates the token with Supabase Auth.
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    user = authUser;
  } catch (error) {
    // When Supabase is unreachable (e.g. placeholder envs, network outage),
    // do not crash with a 500 on all pages. Keep user as null so public pages still render.
    console.warn(
      '[middleware] Supabase unreachable or auth check failed:',
      error instanceof Error ? error.message : error,
    );
  }

  const { pathname, search } = request.nextUrl;
  if (!user && PROTECTED.some((re) => re.test(pathname))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
