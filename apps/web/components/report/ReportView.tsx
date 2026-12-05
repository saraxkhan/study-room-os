'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCheck,
  CheckSquare,
  Download,
  History,
  Layers,
  Pencil,
  RotateCw,
  Square,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { ConceptGraph } from './ConceptGraph';
import type { ActionItem, Flashcard, KeyConcept, SessionReport } from '@/lib/supabase/types';

export function ReportView({
  sessionId,
  roomId,
  roomName,
  initialReport,
  initialFlashcards,
  initialCheckedIndices,
}: {
  sessionId: string;
  roomId: string;
  roomName: string;
  initialReport: SessionReport | null;
  initialFlashcards: Flashcard[];
  initialCheckedIndices: number[];
}) {
  const [report, setReport] = useState<SessionReport | null>(initialReport);
  const [flashcards, setFlashcards] = useState<Flashcard[]>(initialFlashcards);
  const [checkedSet, setCheckedSet] = useState<Set<number>>(() => new Set(initialCheckedIndices));
  const [retrying, setRetrying] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editTopic, setEditTopic] = useState('');

  const reloadReportAndCards = useCallback(async () => {
    const res = await fetch(`/api/sessions/${sessionId}/report`);
    if (!res.ok) return;
    const json = (await res.json()) as { report: SessionReport; flashcards: Flashcard[] };
    setReport(json.report);
    setFlashcards(json.flashcards);
  }, [sessionId]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`report-page:${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_reports',
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => {
          const updated = payload.new as SessionReport | undefined;
          if (updated) {
            setReport(updated);
            if (updated.status === 'ready') {
              void reloadReportAndCards();
            }
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sessionId, reloadReportAndCards]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to retry report generation');
      } else {
        setReport(json.report as SessionReport);
        setFlashcards((json.flashcards as Flashcard[]) ?? []);
        toast.success('Report generated');
      }
      await reloadReportAndCards();
    } catch {
      toast.error('Network error while retrying');
    } finally {
      setRetrying(false);
    }
  };

  const toggleActionItem = async (idx: number) => {
    const nextChecked = !checkedSet.has(idx);
    setCheckedSet((prev) => {
      const copy = new Set(prev);
      if (nextChecked) copy.add(idx);
      else copy.delete(idx);
      return copy;
    });

    const res = await fetch(`/api/sessions/${sessionId}/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIndex: idx, checked: nextChecked }),
    });
    if (!res.ok) {
      toast.error('Failed to save action item');
    }
  };

  const handleDownload = () => {
    if (!report?.summary) return;
    const concepts = (report.key_concepts as KeyConcept[] | undefined) ?? [];
    const items = (report.action_items as ActionItem[] | undefined) ?? [];
    const md = [
      `# ${roomName} — Session Report`,
      '',
      '## Summary',
      report.summary,
      '',
      ...(concepts.length > 0
        ? ['## Key Concepts', ...concepts.map((c) => `- **${c.name}**: ${c.definition}`), '']
        : []),
      ...(items.length > 0
        ? [
            '## Action Items',
            ...items.map((it, i) => `- [${checkedSet.has(i) ? 'x' : ' '}] ${it.text}`),
            '',
          ]
        : []),
      ...(flashcards.length > 0
        ? ['## Flashcards', ...flashcards.map((fc) => `- **Q:** ${fc.front}\n  **A:** ${fc.back}`)]
        : []),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `session-report-${sessionId}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const isGenerating = !report || report.status === 'pending' || report.status === 'processing';
  const concepts = (report?.key_concepts as KeyConcept[] | undefined) ?? [];
  const actionItems = (report?.action_items as ActionItem[] | undefined) ?? [];

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <header className="border-border/60 bg-surface border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href={`/room/${roomId}`}>
              <Button variant="ghost" size="icon-sm" aria-label="Back to room">
                <ArrowLeft className="size-4" />
              </Button>
            </Link>
            <div>
              <p className="label-mono">{roomName}</p>
              <h1 className="text-xl font-bold tracking-tight">Session Report</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/room/${roomId}/replay/${sessionId}`}>
              <Button variant="outline" size="sm">
                <History className="mr-1.5 size-4" /> Replay
              </Button>
            </Link>
            {report?.status === 'ready' && (
              <Button variant="outline" size="sm" onClick={handleDownload}>
                <Download className="mr-1.5 size-4" /> Export MD
              </Button>
            )}
            {flashcards.length > 0 && (
              <Link href={`/study?sessionId=${sessionId}`}>
                <Button variant="primary" size="sm">
                  <BookOpen className="mr-1.5 size-4" /> Study These ({flashcards.length})
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {isGenerating ? (
          <div className="panel flex flex-col items-center justify-center gap-4 p-12 text-center">
            <div className="border-accent size-8 animate-spin rounded-full border-2 border-r-transparent" />
            <div>
              <h2 className="text-lg font-semibold">Generating your report...</h2>
              <p className="text-muted mt-1 text-sm">
                Summarizing transcript, notes, and whiteboard labels. This updates automatically.
              </p>
            </div>
          </div>
        ) : report.status === 'failed' ? (
          <EmptyState
            title="Report generation failed"
            description={report.error || 'An error occurred while generating this report.'}
            action={
              <Button variant="primary" onClick={handleRetry} disabled={retrying}>
                <RotateCw className="mr-2 size-4" />
                {retrying ? 'Retrying...' : 'Retry Generation'}
              </Button>
            }
          />
        ) : (
          <>
            {/* Summary */}
            <section className="panel space-y-3 p-6">
              <div className="flex items-center justify-between">
                <h2 className="label-mono">Summary</h2>
                <Badge tone="success">Ready</Badge>
              </div>
              <p className="text-fg/95 leading-relaxed">{report.summary}</p>
            </section>

            {/* Key Concepts + Graph */}
            {concepts.length > 0 && (
              <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="panel space-y-3 p-5">
                  <h2 className="label-mono">Key Concepts ({concepts.length})</h2>
                  <ul className="space-y-3">
                    {concepts.map((c, idx) => (
                      <li key={idx} className="border-border/60 bg-surface-2 rounded-lg border p-3">
                        <p className="text-accent text-sm font-semibold">{c.name}</p>
                        <p className="text-muted mt-1 text-sm">{c.definition}</p>
                        {c.related?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {c.related.map((r) => (
                              <Badge key={r} tone="neutral">
                                {r}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <ConceptGraph concepts={concepts} />
              </section>
            )}

            {/* Action Items */}
            {actionItems.length > 0 && (
              <section className="panel space-y-3 p-5">
                <h2 className="label-mono">Action Items</h2>
                <ul className="space-y-2">
                  {actionItems.map((item, idx) => {
                    const checked = checkedSet.has(idx);
                    return (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => void toggleActionItem(idx)}
                          className="border-border/60 bg-surface-2 hover:border-accent/40 flex w-full items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors"
                        >
                          {checked ? (
                            <CheckSquare className="text-break mt-0.5 size-4 shrink-0" />
                          ) : (
                            <Square className="text-muted mt-0.5 size-4 shrink-0" />
                          )}
                          <span className={checked ? 'text-muted line-through' : 'text-fg'}>
                            {item.text}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Flashcards */}
            <section className="panel space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="label-mono">Generated Flashcards ({flashcards.length})</h2>
                  {flashcards.some((fc) => !fc.approved) && (
                    <Badge tone="warn">
                      {flashcards.filter((fc) => !fc.approved).length} awaiting approval
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/room/${roomId}/deck`}>
                    <Button variant="outline" size="sm" className="gap-1.5">
                      <Layers className="size-3.5" />
                      Room Deck
                    </Button>
                  </Link>
                  {flashcards.some((fc) => !fc.approved) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={approvingAll}
                      onClick={async () => {
                        setApprovingAll(true);
                        try {
                          const res = await fetch(`/api/sessions/${sessionId}/approve-cards`, {
                            method: 'POST',
                          });
                          if (!res.ok) throw new Error('Failed to approve');
                          setFlashcards((prev) => prev.map((c) => ({ ...c, approved: true })));
                          toast.success('All generated flashcards approved');
                        } catch {
                          toast.error('Failed to approve cards');
                        } finally {
                          setApprovingAll(false);
                        }
                      }}
                      className="gap-1.5"
                    >
                      <CheckCheck className="size-3.5" />
                      {approvingAll ? 'Approving...' : 'Approve All'}
                    </Button>
                  )}
                  {flashcards.some((fc) => fc.approved) && (
                    <Link href={`/study?sessionId=${sessionId}`}>
                      <Button variant="primary" size="sm">
                        Study These Now
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              {flashcards.length === 0 ? (
                <p className="text-muted text-sm">
                  No flashcards were extracted from this session.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {flashcards.map((fc) => {
                    const isEditing = editingId === fc.id;
                    return (
                      <div
                        key={fc.id}
                        className="border-border/60 bg-surface-2 space-y-2 rounded-lg border p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {fc.topic && (
                              <span className="text-accent font-mono text-[10px] uppercase tracking-wider">
                                {fc.topic}
                              </span>
                            )}
                            {!fc.approved && <Badge tone="warn">Draft</Badge>}
                          </div>
                          <div className="flex items-center gap-1">
                            {!fc.approved && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-break h-7 px-2 text-xs"
                                onClick={async () => {
                                  const res = await fetch(`/api/flashcards/${fc.id}`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ approved: true }),
                                  });
                                  if (!res.ok) {
                                    toast.error('Failed to approve card');
                                    return;
                                  }
                                  setFlashcards((prev) =>
                                    prev.map((c) =>
                                      c.id === fc.id ? { ...c, approved: true } : c,
                                    ),
                                  );
                                  toast.success('Card added to room deck');
                                }}
                                title="Approve card"
                              >
                                <Check className="mr-1 size-3.5" />
                                Approve
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Edit flashcard"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingId(null);
                                  return;
                                }
                                setEditingId(fc.id);
                                setEditFront(fc.front);
                                setEditBack(fc.back);
                                setEditTopic(fc.topic ?? '');
                              }}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Delete flashcard"
                              onClick={async () => {
                                const res = await fetch(`/api/flashcards/${fc.id}`, {
                                  method: 'DELETE',
                                });
                                if (!res.ok) {
                                  toast.error('Failed to delete card');
                                  return;
                                }
                                setFlashcards((prev) => prev.filter((c) => c.id !== fc.id));
                                toast.success('Card removed');
                              }}
                              className="text-danger hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2 pt-1">
                            <Input
                              value={editTopic}
                              onChange={(e) => setEditTopic(e.target.value)}
                              placeholder="Topic (optional)"
                            />
                            <Input
                              value={editFront}
                              onChange={(e) => setEditFront(e.target.value)}
                              placeholder="Front"
                            />
                            <textarea
                              rows={2}
                              value={editBack}
                              onChange={(e) => setEditBack(e.target.value)}
                              placeholder="Back"
                              className="border-border bg-surface-2 text-fg placeholder:text-subtle hover:border-border-strong focus:border-accent w-full rounded-[var(--radius-md)] border px-3 py-2 text-sm outline-none transition-colors"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                onClick={async () => {
                                  const res = await fetch(`/api/flashcards/${fc.id}`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      front: editFront,
                                      back: editBack,
                                      topic: editTopic.trim() || null,
                                    }),
                                  });
                                  if (!res.ok) {
                                    toast.error('Failed to update card');
                                    return;
                                  }
                                  const json = (await res.json()) as { card: Flashcard };
                                  setFlashcards((prev) =>
                                    prev.map((c) => (c.id === fc.id ? json.card : c)),
                                  );
                                  setEditingId(null);
                                  toast.success('Card updated');
                                }}
                              >
                                Save
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="text-fg text-sm font-medium">{fc.front}</p>
                            <p className="border-border/40 text-muted border-t pt-2 text-sm">
                              {fc.back}
                            </p>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
