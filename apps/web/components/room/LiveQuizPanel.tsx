'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, Trophy, Users } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

type QuizQuestion = {
  id: string;
  kind: 'mcq' | 'short';
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
};

type QuizData = {
  title: string;
  questions: QuizQuestion[];
};

type ScoreEntry = {
  userId: string;
  name: string;
  score: number;
};

export function LiveQuizPanel({
  roomId,
  sessionId,
  currentUserId,
  currentUserName,
}: {
  roomId: string;
  sessionId: string | null;
  currentUserId: string;
  currentUserName: string;
}) {
  const supabase = createClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [answered, setAnswered] = useState(false);
  const [scores, setScores] = useState<Record<string, ScoreEntry>>({});
  const [generating, setGenerating] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const channel = supabase.channel(`room:${roomId}:quiz`);
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'quiz_start' }, ({ payload }) => {
        const p = payload as { quiz?: QuizData } | undefined;
        if (!p?.quiz) return;
        setQuiz(p.quiz);
        setQIndex(0);
        setAnswer('');
        setAnswered(false);
        setScores({});
        setFinished(false);
        toast.info(`Live quiz started: ${p.quiz.title}`);
      })
      .on('broadcast', { event: 'quiz_advance' }, ({ payload }) => {
        const p = payload as { index?: number; finished?: boolean } | undefined;
        if (p?.finished) {
          setFinished(true);
        } else if (typeof p?.index === 'number') {
          setQIndex(p.index);
          setAnswer('');
          setAnswered(false);
        }
      })
      .on('broadcast', { event: 'quiz_score' }, ({ payload }) => {
        const p = payload as ScoreEntry | undefined;
        if (!p?.userId) return;
        setScores((prev) => ({ ...prev, [p.userId]: p }));
      })
      .subscribe();

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomId, supabase]);

  const startLiveQuiz = async () => {
    if (!sessionId) {
      toast.error('End at least one session first to generate a quiz from its report');
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/quiz`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not generate quiz');
        return;
      }
      const nextQuiz = data as QuizData;
      setQuiz(nextQuiz);
      setQIndex(0);
      setAnswer('');
      setAnswered(false);
      setScores({ [currentUserId]: { userId: currentUserId, name: currentUserName, score: 0 } });
      setFinished(false);

      await channelRef.current?.send({
        type: 'broadcast',
        event: 'quiz_start',
        payload: { quiz: nextQuiz },
      });
    } finally {
      setGenerating(false);
    }
  };

  const submitAnswer = async (val: string) => {
    if (!quiz || answered) return;
    const q = quiz.questions[qIndex];
    if (!q) return;

    setAnswer(val);
    setAnswered(true);

    const isCorrect = val.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
    const prevScore = scores[currentUserId]?.score ?? 0;
    const nextScore = prevScore + (isCorrect ? 1 : 0);

    const entry: ScoreEntry = {
      userId: currentUserId,
      name: currentUserName,
      score: nextScore,
    };
    setScores((prev) => ({ ...prev, [currentUserId]: entry }));

    await channelRef.current?.send({
      type: 'broadcast',
      event: 'quiz_score',
      payload: entry,
    });
  };

  const nextQuestion = async () => {
    if (!quiz) return;
    if (qIndex + 1 >= quiz.questions.length) {
      setFinished(true);
      await channelRef.current?.send({
        type: 'broadcast',
        event: 'quiz_advance',
        payload: { finished: true },
      });
    } else {
      const nextIdx = qIndex + 1;
      setQIndex(nextIdx);
      setAnswer('');
      setAnswered(false);
      await channelRef.current?.send({
        type: 'broadcast',
        event: 'quiz_advance',
        payload: { index: nextIdx },
      });
    }
  };

  const leaderboard = Object.values(scores).sort((a, b) => b.score - a.score);

  if (!quiz) {
    return (
      <div className="panel space-y-3 p-4">
        <div className="flex items-center justify-between">
          <h3 className="label-mono">Live Group Quiz</h3>
          <Badge tone="neutral">
            <Users className="mr-1 size-3" /> Realtime
          </Badge>
        </div>
        <p className="text-muted text-xs">
          Launch an interactive MCQ &amp; short-answer quiz from your latest session for everyone in
          the room.
        </p>
        <Button
          size="sm"
          variant="primary"
          onClick={startLiveQuiz}
          disabled={generating || !sessionId}
          className="w-full"
        >
          <Play className="mr-1.5 size-3.5" />
          {generating ? 'Generating Quiz...' : 'Start Live Quiz'}
        </Button>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="panel space-y-4 p-4">
        <div className="flex items-center gap-2">
          <Trophy className="text-warn size-4" />
          <h3 className="text-sm font-semibold">Quiz Leaderboard</h3>
        </div>
        <div className="space-y-1.5">
          {leaderboard.map((entry, idx) => (
            <div
              key={entry.userId}
              className="bg-surface-2 flex items-center justify-between rounded px-3 py-2 text-xs"
            >
              <span>
                #{idx + 1} {entry.name}
              </span>
              <span className="text-accent font-mono font-bold">
                {entry.score}/{quiz.questions.length}
              </span>
            </div>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => setQuiz(null)} className="w-full">
          Close Quiz
        </Button>
      </div>
    );
  }

  const q = quiz.questions[qIndex]!;
  return (
    <div className="panel space-y-3 p-4">
      <div className="flex items-center justify-between">
        <span className="label-mono">
          Q{qIndex + 1}/{quiz.questions.length}
        </span>
        <Badge tone="accent">Live</Badge>
      </div>
      <p className="text-fg text-sm font-medium">{q.prompt}</p>

      {q.kind === 'mcq' && q.options.length > 0 ? (
        <div className="space-y-1.5">
          {q.options.map((opt) => {
            const isPicked = answer === opt;
            const isRight = opt === q.correctAnswer;
            return (
              <button
                key={opt}
                type="button"
                disabled={answered}
                onClick={() => void submitAnswer(opt)}
                className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                  answered && isRight
                    ? 'border-break bg-break-soft text-break'
                    : answered && isPicked
                      ? 'border-danger bg-danger-soft text-danger'
                      : 'border-border bg-surface-2 hover:border-accent/40'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitAnswer(answer);
          }}
          className="flex gap-1.5"
        >
          <Input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={answered}
            placeholder="Your short answer..."
            className="h-8 text-xs"
          />
          <Button type="submit" size="sm" disabled={answered || !answer.trim()}>
            Submit
          </Button>
        </form>
      )}

      {answered && (
        <div className="border-border bg-surface-2 space-y-2 rounded-md border p-2.5 text-xs">
          <p className="text-break flex items-center gap-1 font-medium">
            <CheckCircle2 className="size-3.5" /> Answer: {q.correctAnswer}
          </p>
          {q.explanation && <p className="text-muted">{q.explanation}</p>}
          <Button size="sm" variant="primary" onClick={nextQuestion} className="w-full">
            {qIndex + 1 >= quiz.questions.length ? 'Show Leaderboard' : 'Next Question'}
          </Button>
        </div>
      )}
    </div>
  );
}
