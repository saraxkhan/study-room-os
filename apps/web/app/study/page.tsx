'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { GRADE_BUTTONS, previewInterval } from '@/lib/srs/sm2';
import { toast } from 'sonner';

type Card = {
  card_id: string;
  room_id: string;
  topic: string;
  front: string;
  back: string;
  ease: number;
  interval_days: number;
  repetitions: number;
};

export default function StudyPage() {
  const router = useRouter();
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [saving, setSaving] = useState(false);

  // We fetch a batch, review them locally, then fetch next batch.
  const fetchDueCards = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('get_due_cards', { p_limit: 20 });

      if (error) {
        toast.error('Failed to load cards');
      } else {
        setCards(data as Card[]);
      }
    } catch {
      toast.error('Unable to reach server');
    } finally {
      setLoading(false);
      setFlipped(false);
    }
  }, []);

  useEffect(() => {
    void fetchDueCards();
  }, [fetchDueCards]);

  const handleGrade = async (grade: number) => {
    if (saving || cards.length === 0) return;
    const currentCard = cards[0];
    if (!currentCard) return;
    setSaving(true);

    try {
      const res = await fetch('/api/flashcards/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId: currentCard.card_id, grade }),
      });
      if (!res.ok) throw new Error('Failed to review');

      // Remove reviewed card
      setCards((prev) => prev.slice(1));
      setFlipped(false);

      // If we finished the local batch, fetch more
      if (cards.length === 1) {
        await fetchDueCards();
      }
    } catch {
      toast.error('Failed to save review');
    } finally {
      setSaving(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if inside an input
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      )
        return;

      if (!flipped && e.code === 'Space') {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && !saving) {
        if (e.key === '1') handleGrade(1);
        if (e.key === '2') handleGrade(3);
        if (e.key === '3') handleGrade(4);
        if (e.key === '4') handleGrade(5);
        if (e.code === 'Space') {
          e.preventDefault();
          handleGrade(4); // default Good on Space
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flipped, saving, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="bg-bg flex min-h-dvh items-center justify-center">
        <div className="text-muted">Loading cards...</div>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="bg-bg flex min-h-dvh flex-col items-center justify-center p-4 text-center">
        <div className="mb-4 text-4xl">🎉</div>
        <h1 className="text-fg mb-2 text-2xl font-bold">You&apos;re all caught up!</h1>
        <p className="text-muted mb-8">No more cards due right now.</p>
        <Button onClick={() => router.push('/dashboard')}>Back to Dashboard</Button>
      </div>
    );
  }

  const card = cards[0];
  if (!card) return null;

  return (
    <div className="bg-bg flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="text-muted mb-8 text-sm font-medium">
        {cards.length} {cards.length === 1 ? 'card' : 'cards'} in this batch
      </div>

      <div
        className="panel hover:border-accent/30 flex min-h-[300px] w-full max-w-2xl cursor-pointer flex-col transition-all"
        onClick={() => !flipped && setFlipped(true)}
      >
        {/* Front */}
        <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
          {card.topic && (
            <div className="text-accent mb-4 text-xs font-semibold uppercase tracking-wider">
              {card.topic}
            </div>
          )}
          <div className="text-fg text-2xl font-medium">{card.front}</div>
        </div>

        {/* Divider */}
        {flipped && <div className="bg-border/50 mx-10 h-px" />}

        {/* Back */}
        {flipped && (
          <div className="flex flex-1 animate-[fade-in_0.2s_ease-out] flex-col items-center justify-center p-10 text-center">
            <div className="text-fg/90 text-xl">{card.back}</div>
          </div>
        )}
      </div>

      <div className="mt-8 flex h-16 items-center justify-center">
        {!flipped ? (
          <Button
            size="lg"
            onClick={() => setFlipped(true)}
            className="w-48 shadow-[var(--shadow-glow)]"
          >
            Show Answer <span className="ml-2 text-xs opacity-60">Space</span>
          </Button>
        ) : (
          <div className="flex animate-[fade-up_0.2s_ease-out] items-center gap-3">
            {GRADE_BUTTONS.map((btn) => {
              const preview = previewInterval(card, btn.grade);
              return (
                <Button
                  key={btn.key}
                  variant="outline"
                  size="lg"
                  className="flex w-24 flex-col gap-1 py-6"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleGrade(btn.grade);
                  }}
                  disabled={saving}
                >
                  <span className="font-semibold">{btn.label}</span>
                  <div className="text-muted flex items-center gap-2 text-[10px] opacity-80">
                    <span>{preview}</span>
                    <span>({btn.key})</span>
                  </div>
                </Button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
