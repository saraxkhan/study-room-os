'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

type AssistantResult = {
  answer: string;
  sources: string[];
  flashcards: Array<{ topic?: string; front: string; back: string }>;
  aiLabel: string;
};

export function AiAssistantPanel({
  roomId,
  reportsCapable,
  getNotesText,
  getBoardLabels,
}: {
  roomId: string;
  reportsCapable: boolean;
  getNotesText: () => string;
  getBoardLabels: () => string[];
}) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AssistantResult | null>(null);

  const runAssistant = async (mode: 'explain' | 'quiz' | 'flashcards') => {
    if (!reportsCapable) {
      toast.error('AI assistant is not configured on this server');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${roomId}/assistant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          question: question.trim() || undefined,
          notesText: getNotesText(),
          boardLabels: getBoardLabels(),
          includeConsentedTranscript: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'AI assistant failed');
        return;
      }
      setResult(data as AssistantResult);
    } finally {
      setLoading(false);
    }
  };

  const saveCard = async (card: { topic?: string; front: string; back: string }) => {
    const res = await fetch('/api/flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, ...card }),
    });
    if (res.ok) toast.success('Saved flashcard to room deck');
  };

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="text-accent size-3.5" />
          <h3 className="label-mono">Room AI Helper</h3>
        </div>
        <Badge tone="accent">Opt-in</Badge>
      </div>

      {!reportsCapable ? (
        <p className="text-muted text-xs">
          Disabled (no AI LLM key configured). Add GEMINI_API_KEY or GROQ_API_KEY to enable.
        </p>
      ) : (
        <>
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your room notes..."
            className="h-8 text-xs"
          />

          <div className="grid grid-cols-3 gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => void runAssistant('explain')}
              className="h-7 px-2 text-[11px]"
            >
              Explain
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => void runAssistant('quiz')}
              className="h-7 px-2 text-[11px]"
            >
              Quiz me
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => void runAssistant('flashcards')}
              className="h-7 px-2 text-[11px]"
            >
              Make cards
            </Button>
          </div>

          {loading && <p className="text-muted text-xs">Thinking from room notes...</p>}

          {result && (
            <div className="border-border/60 bg-surface-2 space-y-2 rounded-lg border p-3 text-xs">
              <Badge tone="neutral">{result.aiLabel}</Badge>
              <p className="text-fg/90 whitespace-pre-wrap">{result.answer}</p>

              {result.sources.length > 0 && (
                <div className="border-border/50 border-t pt-2">
                  <p className="label-mono mb-1">Sources Used</p>
                  <ul className="text-muted list-disc space-y-0.5 pl-4 text-[11px]">
                    {result.sources.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.flashcards.length > 0 && (
                <div className="border-border/50 space-y-1.5 border-t pt-2">
                  <p className="label-mono">Suggested Cards</p>
                  {result.flashcards.map((fc, i) => (
                    <div key={i} className="border-border/50 bg-bg/40 rounded border p-2">
                      <p className="text-fg font-medium">{fc.front}</p>
                      <p className="text-muted">{fc.back}</p>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void saveCard(fc)}
                        className="text-accent mt-1 h-6 px-2 text-[11px]"
                      >
                        + Save to Deck
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
