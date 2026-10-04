import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { createAdminClient } from '@/lib/supabase/admin';

// Exposed for the client to hit before generating.
const Body = z.object({
  p_slug: z.string(),
});

export const POST = route(async (req) => {
  const { p_slug } = await parseJson(req, Body);
  const admin = createAdminClient();

  // Validate slug exists
  const { data: room, error: findError } = await admin.from('rooms').select('id').eq('slug', p_slug).maybeSingle();
  if (findError) throw findError;
  if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

  return NextResponse.json({ id: room.id });
});
