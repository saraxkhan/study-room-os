import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCapabilities } from '@/lib/env.server';
import RoomLayout from '@/components/room/RoomLayout';

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/room/${roomId}`);
  }

  const { data: member } = await supabase
    .from('room_members')
    .select('role')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) {
    const admin = createAdminClient();
    const { data: roomSlug } = await admin
      .from('rooms')
      .select('slug')
      .eq('id', roomId)
      .maybeSingle();
    if (roomSlug?.slug) {
      redirect(`/r/${roomSlug.slug}`);
    }
    notFound();
  }

  let { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) {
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

    const { data: retryProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();
    profile = retryProfile;
  }

  if (!profile) throw new Error('Profile missing');

  const [{ data: room }, { data: activeSession }, { data: endedSession }] = await Promise.all([
    supabase.from('rooms').select('*').eq('id', roomId).single(),
    supabase.from('sessions').select('*').eq('room_id', roomId).is('ended_at', null).maybeSingle(),
    supabase
      .from('sessions')
      .select('id')
      .eq('room_id', roomId)
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!room) notFound();

  return (
    <RoomLayout
      initialRoom={room}
      role={member.role}
      profile={profile}
      initialActiveSession={activeSession ?? null}
      latestEndedSessionId={endedSession?.id ?? null}
      capabilities={getCapabilities()}
    />
  );
}
