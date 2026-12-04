import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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

  // Ensure user is a member (room_members primary key is (room_id, user_id), no 'id' column)
  const { data: member } = await supabase
    .from('room_members')
    .select('role')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!member) {
    // If we have a slug for this room, redirect to join gate
    const { data: room } = await supabase.from('rooms').select('slug').eq('id', roomId).single();
    if (room?.slug) {
      redirect(`/r/${room.slug}`);
    } else {
      throw new Error('Not a member of this room');
    }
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

  return <RoomLayout roomId={roomId} profile={profile} />;
}
