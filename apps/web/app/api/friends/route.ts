import { NextResponse } from 'next/server';
import { route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';

export const GET = route(async (req) => {
  const { user, supabase } = await requireUser();
  const admin = createAdminClient();
  const { searchParams } = new URL(req.url);
  const handleQuery = searchParams.get('handle')?.trim().replace(/^@+/, '').toLowerCase();

  // Handle lookup mode (excludes blocked users and self)
  if (handleQuery) {
    if (handleQuery.length < 2) {
      return NextResponse.json({ results: [] });
    }
    const { data: matches } = await admin
      .from('profiles')
      .select('id, display_name, handle, avatar_url, color')
      .ilike('handle', `${handleQuery}%`)
      .neq('id', user.id)
      .limit(8);

    const { data: blocks } = await supabase
      .from('friendships')
      .select('requester_id, addressee_id')
      .eq('status', 'blocked')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    const blockedIds = new Set(
      (blocks ?? []).map((b) => (b.requester_id === user.id ? b.addressee_id : b.requester_id)),
    );

    const results = (matches ?? []).filter((m) => !blockedIds.has(m.id));
    return NextResponse.json({ results });
  }

  // Full friends list mode
  const { data: rows, error } = await supabase
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const list = rows ?? [];
  const otherIds = Array.from(
    new Set(list.map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id))),
  );

  const profileMap = new Map<
    string,
    {
      id: string;
      display_name: string;
      handle: string | null;
      avatar_url: string | null;
      color: string;
      timezone: string;
      show_activity: boolean;
    }
  >();
  const presenceMap = new Map<
    string,
    { status: string; room_id: string | null; updated_at: string; room_name?: string }
  >();

  if (otherIds.length > 0) {
    const [{ data: profiles }, { data: presences }] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, display_name, handle, avatar_url, color, timezone, show_activity')
        .in('id', otherIds),
      supabase.from('user_presence').select('*').in('user_id', otherIds),
    ]);

    for (const p of profiles ?? []) profileMap.set(p.id, p);

    const roomIds = Array.from(
      new Set((presences ?? []).map((p) => p.room_id).filter((id): id is string => Boolean(id))),
    );
    const roomNames = new Map<string, string>();
    if (roomIds.length > 0) {
      const { data: rms } = await admin.from('rooms').select('id, name').in('id', roomIds);
      for (const r of rms ?? []) roomNames.set(r.id, r.name);
    }

    for (const pr of presences ?? []) {
      presenceMap.set(pr.user_id, {
        status: pr.status,
        room_id: pr.room_id,
        updated_at: pr.updated_at,
        room_name: pr.room_id ? roomNames.get(pr.room_id) : undefined,
      });
    }
  }

  const enriched = list.map((f) => {
    const peerId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
    return {
      ...f,
      direction: f.requester_id === user.id ? 'outgoing' : 'incoming',
      peer: profileMap.get(peerId) ?? null,
      presence: f.status === 'accepted' ? (presenceMap.get(peerId) ?? null) : null,
    };
  });

  return NextResponse.json({ friendships: enriched });
});
