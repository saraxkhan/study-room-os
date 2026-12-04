import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route, unauthorized } from '@/lib/api';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  slug: z.string().min(1, 'slug is required'),
});

export const POST = route(async (req) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw unauthorized();

  const body = await parseJson(req, Body);

  // Rate limit: 20 join attempts per minute per user
  await rateLimit(`join_room:${user.id}`, 20, 60_000);

  // Ensure a profiles row exists (anonymous users won't have one yet)
  const admin = createAdminClient();
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.email ? user.email.split('@')[0] : undefined) ??
    'Guest';

  await admin
    .from('profiles')
    .upsert(
      { id: user.id, display_name: displayName },
      { onConflict: 'id', ignoreDuplicates: true },
    );

  // Call join_room RPC with the user's server client (RLS applies)
  const { data: roomId, error } = await supabase.rpc('join_room', {
    p_slug: body.slug,
  });

  if (error) throw error;

  return NextResponse.json({ id: roomId }, { status: 200 });
});
