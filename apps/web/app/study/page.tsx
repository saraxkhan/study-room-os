'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { createClient } from '@/lib/supabase/client';
import { GRADE_BUTTONS, previewInterval, type Grade } from '@/lib/srs/sm2';
import { computeStudySummary, type ReviewRecord } from '@/lib/study/sessionSummary';

type Card = {
  card_id: string;
  room_id: string;
  topic: string | null;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  repetitions: number;
};

type RoomOption = { id: string; name: string };

type UndoEntry = {
  card: Card;
  previousProgress: {
    ease: number;
    interval_days: number;
    repetitions: number;
    due_at: string;
    last_reviewed_at: string | null;
  } | null;
};

function StudyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get('roomId') || '';
  const sessionId = searchParams.get('sessionId') || '';

  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState(initialRoomId);
  const [cards, setCards] = useState<Card[]>([]);
  const [counts, setCounts] = useState({ total: 0, learned: 0, dueToday: 0 });
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadMetadata = useCallback(async (roomId: string) => {
    const supabase = createClient();
    const [{ data: myRooms }, totalRes, learnedRes] = await Promise.all([
      supabase.from('rooms').select('id, name').order('created_at', { ascending: false }),
      roomId
        ? supabase
            .from('flashcards')
            .select('id', { count: 'exact', head: true })
            .eq('room_id', roomId)
        : supabase.from('flashcards').select('id', { count: 'exact', head: true }),
      supabase
        .from('card_progress')
        .select('card_id', { count: 'exact', head: true })
        .gt('repetitions', 0),
    ]);
    if (myRooms) setRooms(myRooms);
    setCounts((prev) => ({
      ...prev,
      total: totalRes.count ?? 0,
      learned: learnedRes.count ?? 0,
    }));
  }, []);

  const fetchDueCards = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('get_due_cards', {
        p_limit: 20,
        p_room_id: selectedRoomId || null,
        p_session_id: sessionId || null,
      });

      if (error) {
        toast.error('Failed to load due cards');
      } else {
        const list = (data as Card[]) ?? [];
        setCards(list);
        setCounts((prev) => ({ ...prev, dueToday: list.length }));
      }
      await loadMetadata(selectedRoomId);
    } catch {
      toast.error('Unable to reach server');
    } finally {
      setLoading(false);
      setFlipped(false);
    }
  }, [selectedRoomId, sessionId, loadMetadata]);

  useEffect(() => {
    void fetchDueCards();
  }, [fetchDueCards]);

  const handleGrade = useCallback(
    async (grade: Grade) => {
      if (saving || cards.length === 0) return;
      const currentCard = cards[0];
      if (!currentCard) return;
      setSaving(true);

      try {
        const reviewId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const res = await fetch('/api/flashcards/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cardId: currentCard.card_id, grade, reviewId }),
        });
        if (!res.ok) throw new Error('Failed to review');
        const json = (await res.json()) as {
          previousProgress: UndoEntry['previousProgress'];
        };

        setLastUndo({ card: currentCard, previousProgress: json.previousProgress });
        setReviews((prev) => [...prev, { cardId: currentCard.card_id, grade }]);
        setCards((prev) => prev.slice(1));
        setFlipped(false);

        if (cards.length === 1) {
          await fetchDueCards();
        }
      } catch {
        toast.error('Failed to save review');
      } finally {
        setSaving(false);
      }
    },
    [saving, cards, fetchDueCards],
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/flashcards/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardId: lastUndo.card.card_id,
          previousProgress: lastUndo.previousProgress,
        }),
      });
      if (!res.ok) throw new Error('Undo failed');

      setCards((prev) => [lastUndo.card, ...prev]);
      setReviews((prev) => prev.slice(0, -1));
      setLastUndo(null);
      setFlipped(false);
      toast.success('Undid last rating');
    } catch {
      toast.error('Could not undo last rating');
    } finally {
      setSaving(false);
    }
  }, [lastUndo, saving]);

  // Keyboard shortcuts: Space = flip/Good, 1-4 = grades, u/z = undo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.key === 'u' || e.key === 'z') && lastUndo && !saving) {
        e.preventDefault();
        void handleUndo();
        return;
      }

      if (!flipped && e.code === 'Space') {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && !saving) {
        if (e.key === '1') void handleGrade(1);
        if (e.key === '2') void handleGrade(3);
        if (e.key === '3') void handleGrade(4);
        if (e.key === '4') void handleGrade(5);
        if (e.code === 'Space') {
          e.preventDefault();
          void handleGrade(4);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flipped, saving, lastUndo, handleGrade, handleUndo]);

  const summary = computeStudySummary(reviews);

  return (
    <div className="bg-bg text-fg flex min-h-dvh flex-col">
      <header className="border-border/60 bg-surface border-b">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon-sm" aria-label="Back to dashboard">
                <ArrowLeft className="size-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Spaced Repetition</h1>
              <p className="text-muted font-mono text-[11px]">
                DUE: {cards.length} · LEARNED: {counts.learned} · TOTAL: {counts.total}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lastUndo && (
              <Button variant="outline" size="sm" onClick={handleUndo} disabled={saving}>
                <Undo2 className="mr-1.5 size-3.5" /> Undo (U)
              </Button>
            )}
            <select
              aria-label="Filter flashcards by room"
              value={selectedRoomId}
              onChange={(e) => {
                setSelectedRoomId(e.target.value);
                setReviews([]);
                setLastUndo(null);
              }}
              className="border-border bg-surface-2 text-fg focus:border-accent h-9 rounded-[var(--radius-md)] border px-3 text-xs outline-none"
            >
              <option value="">All rooms</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center p-4 sm:p-6">
        {loading ? (
          <div className="text-muted text-sm">Loading due cards...</div>
        ) : cards.length === 0 ? (
          summary.total > 0 ? (
            <div className="panel w-full max-w-md space-y-5 p-8 text-center">
              <CheckCircle2 className="text-break mx-auto size-10" />
              <div>
                <h2 className="text-2xl font-bold">Session Complete!</h2>
                <p className="text-muted mt-2 text-sm">
                  {summary.total} {summary.total === 1 ? 'card' : 'cards'} reviewed ·{' '}
                  <span className="text-break font-semibold">{summary.goodPlusPercent}%</span> Good+
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <Button variant="outline" onClick={() => router.push('/dashboard')}>
                  Back to Dashboard
                </Button>
                <Button variant="primary" onClick={() => void fetchDueCards()}>
                  Check Again
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState
              title="You're all caught up!"
              description="No flashcards are due right now. End a study session or select another room to generate more."
              action={<Button onClick={() => router.push('/dashboard')}>Back to Dashboard</Button>}
            />
          )
        ) : (
          <>
            {/* Progress bar */}
            <div className="mb-6 w-full max-w-2xl space-y-2">
              <div className="text-muted flex justify-between font-mono text-xs">
                <span>
                  {cards.length} {cards.length === 1 ? 'CARD' : 'CARDS'} REMAINING
                </span>
                <span>{reviews.length} REVIEWED THIS RUN</span>
              </div>
              <div className="bg-surface-2 h-1.5 w-full overflow-hidden rounded-full">
                <div
                  className="bg-accent h-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((reviews.length / Math.max(1, reviews.length + cards.length)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            <div
              className="panel hover:border-accent/40 flex min-h-[280px] w-full max-w-2xl cursor-pointer flex-col transition-all"
              onClick={() => !flipped && setFlipped(true)}
            >
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                {cards[0]!.topic && (
                  <div className="text-accent mb-3 font-mono text-xs font-semibold uppercase tracking-wider">
                    {cards[0]!.topic}
                  </div>
                )}
                <div className="text-fg text-xl font-medium sm:text-2xl">{cards[0]!.front}</div>
              </div>

              {flipped && <div className="bg-border/60 mx-8 h-px" />}

              {flipped && (
                <div className="flex flex-1 animate-[fade-up_0.2s_ease-out] flex-col items-center justify-center p-8 text-center">
                  <div className="text-fg/90 text-lg sm:text-xl">{cards[0]!.back}</div>
                </div>
              )}
            </div>

            <div className="mt-8 flex min-h-16 items-center justify-center">
              {!flipped ? (
                <Button
                  size="lg"
                  onClick={() => setFlipped(true)}
                  className="w-52 shadow-[var(--shadow-glow)]"
                >
                  Show Answer <span className="ml-2 text-xs opacity-60">Space</span>
                </Button>
              ) : (
                <div className="grid animate-[fade-up_0.2s_ease-out] grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
                  {GRADE_BUTTONS.map((btn) => {
                    const preview = previewInterval(cards[0]!, btn.grade);
                    return (
                      <Button
                        key={btn.key}
                        variant="outline"
                        size="lg"
                        className="flex min-h-14 w-28 flex-col gap-0.5 py-3"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleGrade(btn.grade);
                        }}
                        disabled={saving}
                      >
                        <span className="font-semibold">{btn.label}</span>
                        <span className="text-muted font-mono text-[10px]">
                          {preview} ({btn.key})
                        </span>
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default function StudyPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-bg text-muted flex min-h-dvh items-center justify-center">
          Loading study session...
        </div>
      }
    >
      <StudyInner />
    </Suspense>
  );
}
