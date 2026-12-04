'use client';

import { useEffect, useState } from 'react';
import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import { useYDoc } from '@/lib/yjs/useYDoc';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type TodoItem = {
  id: string;
  text: string;
  done: boolean;
};

/**
 * Shared Yjs-backed session checklist ("Today we'll do..."), stored in the
 * room's `notes` Y.Doc under `session-todos` so it persists automatically.
 */
export function SharedTodoPanel({ roomId }: { roomId: string }) {
  const { doc } = useYDoc(roomId, 'notes');
  const [items, setItems] = useState<TodoItem[]>([]);
  const [draft, setDraft] = useState('');

  const yTodos = doc.getArray<TodoItem>('session-todos');

  useEffect(() => {
    const sync = () => setItems(yTodos.toArray());
    sync();
    yTodos.observe(sync);
    return () => yTodos.unobserve(sync);
  }, [yTodos]);

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    yTodos.push([{ id: crypto.randomUUID(), text, done: false }]);
    setDraft('');
  };

  const toggleItem = (idx: number) => {
    const item = yTodos.get(idx);
    if (!item) return;
    doc.transact(() => {
      yTodos.delete(idx, 1);
      yTodos.insert(idx, [{ ...item, done: !item.done }]);
    });
  };

  const removeItem = (idx: number) => {
    yTodos.delete(idx, 1);
  };

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h3 className="label-mono">Today&apos;s Goals</h3>
        <span className="text-muted font-mono text-[10px]">
          {items.filter((i) => i.done).length}/{items.length}
        </span>
      </div>

      <form onSubmit={addItem} className="flex gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a shared goal..."
          className="h-8 text-xs"
        />
        <Button type="submit" size="icon-sm" variant="secondary" aria-label="Add goal">
          <Plus className="size-3.5" />
        </Button>
      </form>

      {items.length === 0 ? (
        <p className="text-muted text-xs">No shared goals yet.</p>
      ) : (
        <ul className="max-h-44 space-y-1.5 overflow-y-auto">
          {items.map((item, idx) => (
            <li key={item.id} className="group flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => toggleItem(idx)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                {item.done ? (
                  <CheckSquare className="text-break size-3.5 shrink-0" />
                ) : (
                  <Square className="text-muted size-3.5 shrink-0" />
                )}
                <span
                  className={item.done ? 'text-muted truncate line-through' : 'text-fg truncate'}
                >
                  {item.text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => removeItem(idx)}
                aria-label="Remove goal"
                className="text-muted hover:text-danger opacity-0 group-hover:opacity-100"
              >
                <Trash2 className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
