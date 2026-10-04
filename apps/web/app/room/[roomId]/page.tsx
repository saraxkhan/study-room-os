import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import RoomLayout from '@/components/room/RoomLayout';

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/room/${roomId}`);
  }

  // Ensure user is a member
  const { data: member } = await supabase
    .from('room_members')
    .select('id')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .single();

  if (!member) {
    // If we have a slug for this room, redirect to join gate
    const { data: room } = await supabase.from('rooms').select('slug').eq('id', roomId).single();
    if (room?.slug) {
      redirect(`/r/${room.slug}`);
    } else {
      throw new Error('Not a member of this room');
    }
  }

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();

  if (!profile) throw new Error('Profile missing');

  return <RoomLayout roomId={roomId} profile={profile} />;
}
