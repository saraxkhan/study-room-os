import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ReportView } from '@/components/report/ReportView';

export default async function ReportPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/report/${sessionId}`);

  const { data: session } = await supabase
    .from('sessions')
    .select('id, room_id')
    .eq('id', sessionId)
    .maybeSingle();

  if (!session) notFound();

  const [{ data: room }, { data: report }, { data: flashcards }, { data: checks }] =
    await Promise.all([
      supabase.from('rooms').select('name').eq('id', session.room_id).single(),
      supabase.from('session_reports').select('*').eq('session_id', sessionId).maybeSingle(),
      supabase
        .from('flashcards')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true }),
      supabase
        .from('session_action_checks')
        .select('item_index, checked')
        .eq('session_id', sessionId)
        .eq('user_id', user.id),
    ]);

  const checkedIndices = (checks ?? []).filter((c) => c.checked).map((c) => c.item_index);

  return (
    <ReportView
      sessionId={sessionId}
      roomId={session.room_id}
      roomName={room?.name ?? 'Study Room'}
      initialReport={report ?? null}
      initialFlashcards={flashcards ?? []}
      initialCheckedIndices={checkedIndices}
    />
  );
}
