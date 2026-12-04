import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rateLimit';
import { validateRoomName } from '@/lib/safety/moderation';

const Body = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  focusSeconds: z.number().int().min(60).max(7200).optional(),
  breakSeconds: z.number().int().min(60).max(3600).optional(),
  focusMode: z.boolean().optional(),
  visibility: z.enum(['private', 'friends', 'link']).optional(),
  weeklyGoalMinutes: z.number().int().min(30).max(10080).optional(),
});

export const POST = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, Body);

  const nameCheck = validateRoomName(body.name);
  if (!nameCheck.ok) throw badRequest(nameCheck.error);

  await rateLimit(`create_room:${user.id}`, 10, 60_000);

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

  const { data, error } = await supabase
    .from('rooms')
    .insert({
      name: nameCheck.name,
      owner_id: user.id,
      focus_seconds: body.focusSeconds ?? 1500,
      break_seconds: body.breakSeconds ?? 300,
      focus_mode: body.focusMode ?? true,
      visibility: body.visibility ?? 'link',
      weekly_goal_minutes: body.weeklyGoalMinutes ?? 300,
    })
    .select('id, slug')
    .single();
  if (error) throw error;

  return NextResponse.json(data, { status: 201 });
});
