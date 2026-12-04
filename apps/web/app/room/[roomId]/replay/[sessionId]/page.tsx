import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SessionReplay } from '@/components/room/SessionReplay';

export default async function ReplayPage({
  params,
}: {
  params: Promise<{ roomId: string; sessionId: string }>;
}) {
  const { roomId, sessionId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/room/${roomId}/replay/${sessionId}`);

  const [{ data: room }, { data: session }, { data: events }, { data: transcripts }] =
    await Promise.all([
      supabase.from('rooms').select('id, name').eq('id', roomId).maybeSingle(),
      supabase
        .from('sessions')
        .select('id, room_id, started_at, ended_at')
        .eq('id', sessionId)
        .eq('room_id', roomId)
        .maybeSingle(),
      supabase
        .from('activity_events')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true }),
      supabase
        .from('transcript_segments')
        .select('*')
        .eq('session_id', sessionId)
        .order('offset_seconds', { ascending: true }),
    ]);

  if (!room || !session) notFound();

  const userIds = Array.from(
    new Set(
      [
        ...(events ?? []).map((e) => e.user_id),
        ...(transcripts ?? []).map((t) => t.speaker_id),
      ].filter((id): id is string => Boolean(id)),
    ),
  );

  const speakerNames: Record<string, string> = {};
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name')
      .in('id', userIds);
    for (const p of profiles ?? []) {
      speakerNames[p.id] = p.display_name;
    }
  }

  return (
    <SessionReplay
      roomId={roomId}
      roomName={room.name}
      sessionId={sessionId}
      startedAt={session.started_at}
      endedAt={session.ended_at}
      events={events ?? []}
      transcripts={transcripts ?? []}
      speakerNames={speakerNames}
    />
  );
}
