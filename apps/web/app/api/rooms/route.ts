import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rateLimit';

const Body = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  focusSeconds: z.number().int().min(60).max(7200).optional(),
  breakSeconds: z.number().int().min(60).max(3600).optional(),
  focusMode: z.boolean().optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);

  // Rate limit: 10 room creations per minute per user
  await rateLimit(`create_room:${user.id}`, 10, 60_000);

  // Ensure profiles row exists for this user (upsert id + display_name via admin client if missing)
  const admin = createAdminClient();
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.email ? user.email.split('@')[0] : undefined) ??
    'Student';

  await admin.from('profiles').upsert(
    {
      id: user.id,
      display_name: displayName,
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );

  // Insert with the user's client so RLS enforces owner_id = auth.uid().
  const { data, error } = await supabase
    .from('rooms')
    .insert({
      name: body.name,
      owner_id: user.id,
      focus_seconds: body.focusSeconds ?? 1500,
      break_seconds: body.breakSeconds ?? 300,
      focus_mode: body.focusMode ?? true,
    })
    .select('id, slug')
    .single();
  if (error) throw error;

  return NextResponse.json(data, { status: 201 });
});
