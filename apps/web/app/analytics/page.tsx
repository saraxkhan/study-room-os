import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, BarChart3 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { AnalyticsCharts } from '@/components/analytics/AnalyticsCharts';
import { computeStudyAnalytics } from '@/lib/analytics/studyAnalytics';

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) redirect('/login?next=/analytics');

  const [
    { data: cards },
    { data: progress },
    { data: reviews },
    { data: focusLogs },
    { data: sessions },
  ] = await Promise.all([
    supabase.from('flashcards').select('id, topic').eq('approved', true),
    supabase.from('card_progress').select('card_id, repetitions').eq('user_id', user.id),
    supabase
      .from('card_reviews')
      .select('grade, reviewed_at')
      .eq('user_id', user.id)
      .order('reviewed_at', { ascending: true })
      .limit(500),
    supabase
      .from('focus_logs')
      .select('created_at, focus_seconds')
      .eq('user_id', user.id)
      .limit(500),
    supabase
      .from('sessions')
      .select('started_at, ended_at')
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: true })
      .limit(50),
  ]);

  const summary = computeStudyAnalytics({
    cards: cards ?? [],
    progress: progress ?? [],
    reviews: reviews ?? [],
    focusLogs: focusLogs ?? [],
    sessions: sessions ?? [],
  });

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <header className="border-border/60 bg-surface border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon-sm" aria-label="Back to dashboard">
                <ArrowLeft className="size-4" />
              </Button>
            </Link>
            <div>
              <p className="label-mono">Private Insights</p>
              <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
                <BarChart3 className="text-accent size-5" /> Study Analytics
              </h1>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <AnalyticsCharts data={summary} />
      </main>
    </div>
  );
}
