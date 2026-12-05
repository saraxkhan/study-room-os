'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Download,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Flashcard } from '@/lib/supabase/types';

type DeckCard = Flashcard & { failCount: number; isLeech: boolean };

export function RoomDeckManager({ roomId, roomName }: { roomId: string; roomName: string }) {
  const [cards, setCards] = useState<DeckCard[]>([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<DeckCard | null>(null);

  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [topic, setTopic] = useState('');
  const [importText, setImportText] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/flashcards?roomId=${roomId}`);
      if (!res.ok) return;
      const json = (await res.json()) as { cards: DeckCard[] };
      setCards(json.cards);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          front: front.trim(),
          back: back.trim(),
          topic: topic.trim() || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || 'Could not create card');
        return;
      }
      toast.success('Card added');
      setFront('');
      setBack('');
      setTopic('');
      setCreateOpen(false);
      await loadCards();
    } finally {
      setSaving(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/flashcards/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          front: editing.front,
          back: editing.back,
          topic: editing.topic || null,
          approved: true,
        }),
      });
      if (!res.ok) {
        toast.error('Failed to update card');
        return;
      }
      toast.success('Card updated');
      setEditing(null);
      await loadCards();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/flashcards/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setCards((prev) => prev.filter((c) => c.id !== id));
      toast.success('Card deleted');
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/flashcards/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, content: importText }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Import failed');
        return;
      }
      toast.success(
        `Imported ${data.imported} cards (${data.duplicatesSkipped} duplicates skipped)`,
      );
      setImportText('');
      setImportOpen(false);
      await loadCards();
    } finally {
      setSaving(false);
    }
  };

  const topics = Array.from(
    new Set(cards.map((c) => c.topic).filter((t): t is string => Boolean(t))),
  );
  const filtered = topicFilter ? cards.filter((c) => (c.topic || '') === topicFilter) : cards;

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
              <h1 className="text-xl font-bold tracking-tight">Room Deck ({cards.length})</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="mr-1.5 size-4" /> Import CSV/TSV
            </Button>
            <a href={`/api/flashcards/export?roomId=${roomId}`} download>
              <Button variant="outline" size="sm">
                <Download className="mr-1.5 size-4" /> Export CSV
              </Button>
            </a>
            <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 size-4" /> New Card
            </Button>
            <Link href={`/study?roomId=${roomId}`}>
              <Button variant="secondary" size="sm">
                <BookOpen className="mr-1.5 size-4" /> Study Room
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {topics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={topicFilter === '' ? 'primary' : 'outline'}
              onClick={() => setTopicFilter('')}
            >
              All ({cards.length})
            </Button>
            {topics.map((t) => (
              <Button
                key={t}
                size="sm"
                variant={topicFilter === t ? 'primary' : 'outline'}
                onClick={() => setTopicFilter(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        )}

        {loading ? (
          <p className="text-muted text-sm">Loading deck...</p>
        ) : filtered.length === 0 ? (
          <div className="panel border-dashed p-10 text-center">
            <p className="text-base font-medium">No flashcards in this deck yet</p>
            <p className="text-muted mt-1 text-sm">
              Add a card manually, import a CSV/Anki TSV deck, or end a study session for AI cards.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((card) => (
              <div key={card.id} className="panel flex flex-col justify-between gap-3 p-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {card.topic && <Badge tone="accent">{card.topic}</Badge>}
                      {!card.approved && <Badge tone="warn">Pending Review</Badge>}
                      {card.isLeech && (
                        <Badge tone="danger" title="Failed 8+ times — consider rewriting">
                          <AlertTriangle className="size-3" /> Leech
                        </Badge>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Edit card"
                        onClick={() => setEditing(card)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete card"
                        onClick={() => void handleDelete(card.id)}
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-fg text-sm font-semibold">{card.front}</p>
                  <p className="border-border/50 text-muted border-t pt-2 text-sm">{card.back}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Card Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Flashcard</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3 pt-2">
            <div className="space-y-1">
              <Label htmlFor="fc-topic">Topic (optional)</Label>
              <Input
                id="fc-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Organic Chemistry"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fc-front">Front (Question)</Label>
              <Input
                id="fc-front"
                value={front}
                onChange={(e) => setFront(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fc-back">Back (Answer)</Label>
              <Input id="fc-back" value={back} onChange={(e) => setBack(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Card'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Card Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Flashcard</DialogTitle>
          </DialogHeader>
          {editing && (
            <form onSubmit={handleEditSave} className="space-y-3 pt-2">
              <div className="space-y-1">
                <Label>Topic</Label>
                <Input
                  value={editing.topic ?? ''}
                  onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Front</Label>
                <Input
                  value={editing.front}
                  onChange={(e) => setEditing({ ...editing, front: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Back</Label>
                <Input
                  value={editing.back}
                  onChange={(e) => setEditing({ ...editing, back: e.target.value })}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  Save
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Bulk CSV / TSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import CSV or Anki TSV</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleImport} className="space-y-3 pt-2">
            <p className="text-muted text-xs">
              Paste rows formatted as <code>front,back,topic</code> (CSV) or tab-separated Anki TSV.
              Duplicates are skipped automatically.
            </p>
            <textarea
              rows={8}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                'front,back,topic\n"What is a CRDT?","Conflict-free replicated data type",Systems'
              }
              className="border-border bg-surface-2 text-fg focus:border-accent w-full rounded-[var(--radius-md)] border p-3 font-mono text-xs outline-none"
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setImportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Importing...' : 'Import Cards'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
