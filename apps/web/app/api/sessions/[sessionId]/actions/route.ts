import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJson, route } from '@/lib/api';
import { requireSessionMember } from '@/lib/auth/requireMember';

const Body = z.object({
  itemIndex: z.number().int().min(0).max(50),
  checked: z.boolean(),
});

type Ctx = { params: Promise<{ sessionId: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const { sessionId } = await params;
  const { user, supabase } = await requireSessionMember(sessionId);

  const { data, error } = await supabase
    .from('session_action_checks')
    .select('item_index, checked')
    .eq('session_id', sessionId)
    .eq('user_id', user.id);
  if (error) throw error;

  const checkedIndices = (data ?? []).filter((r) => r.checked).map((r) => r.item_index);
  return NextResponse.json({ checkedIndices });
});

export const POST = route<Ctx>(async (req, { params }) => {
  const { sessionId } = await params;
  const { user, supabase } = await requireSessionMember(sessionId);
  const { itemIndex, checked } = await parseJson(req, Body);

  const { error } = await supabase.from('session_action_checks').upsert(
    {
      session_id: sessionId,
      user_id: user.id,
      item_index: itemIndex,
      checked,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'session_id,user_id,item_index' },
  );
  if (error) throw error;

  return NextResponse.json({ ok: true, itemIndex, checked });
});
