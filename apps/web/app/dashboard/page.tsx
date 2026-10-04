import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { CreateRoomDialog } from './CreateRoomDialog';
import { UserHeatmap } from '@/components/dashboard/UserHeatmap';

type RoomRow = {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  room_members: { role: string; joined_at: string }[];
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    redirect('/login');
  }

  // Get user's rooms
  const { data: rooms } = await supabase
    .from('rooms')
    .select(`
      id,
      name,
      slug,
      created_at,
      room_members!inner (
        role,
        joined_at
      )
    `)
    .eq('room_members.user_id', user.id)
    .order('created_at', { ascending: false }) as unknown as { data: RoomRow[] | null };

  // Fetch user's focus logs for the heatmap
  const { data: focusData } = await supabase
    .from('daily_focus')
    .select('day, focus_seconds')
    .eq('user_id', user.id);

  return (
    <div className="min-h-dvh bg-bg p-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-fg">Dashboard</h1>
            <p className="text-muted">Manage your study rooms and track your progress.</p>
          </div>
          <CreateRoomDialog />
        </header>

        <UserHeatmap focusData={focusData || []} />

        {rooms && rooms.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => (
              <Link key={room.id} href={`/room/${room.id}`}>
                <div className="panel p-6 hover:border-accent/50 transition-colors cursor-pointer group">
                  <h3 className="font-semibold text-lg text-fg group-hover:text-accent transition-colors">
                    {room.name}
                  </h3>
                  <div className="mt-4 flex justify-between items-center text-sm text-muted">
                    <span>Role: {room.room_members[0]?.role}</span>
                    <span className="font-mono text-xs">/r/{room.slug}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="panel p-12 text-center flex flex-col items-center justify-center border-dashed border-2">
            <h3 className="text-lg font-medium text-fg mb-2">No rooms yet</h3>
            <p className="text-muted text-sm max-w-sm">Create a study room to get started and invite your peers to collaborate.</p>
          </div>
        )}
      </div>
    </div>
  );
}
