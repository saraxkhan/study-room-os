import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { RoomDeckManager } from '@/components/study/RoomDeckManager';

export default async function RoomDeckPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/room/${roomId}/deck`);

  const { data: room } = await supabase
    .from('rooms')
    .select('id, name')
    .eq('id', roomId)
    .maybeSingle();

  if (!room) notFound();

  return <RoomDeckManager roomId={room.id} roomName={room.name} />;
}
