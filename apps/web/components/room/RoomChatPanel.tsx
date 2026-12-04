'use client';

import { useEffect, useRef, useState } from 'react';
import { Flag, Send, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { relativeTime } from '@/lib/utils';
import type { RoomMessage } from '@/lib/supabase/types';

const QUICK_REACTIONS = ['👍', '🔥', '☕', '💪'] as const;
const NUDGES = ['Time to start?', 'Take a break?'] as const;

export function RoomChatPanel({
  roomId,
  currentUserId,
  isOwner,
  onSendReaction,
}: {
  roomId: string;
  currentUserId: string;
  isOwner: boolean;
  onSendReaction: (emoji: string) => void;
}) {
  const supabase = createClient();
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [profiles, setProfiles] = useState<Record<string, { display_name: string; color: string }>>(
    {},
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetch(`/api/rooms/${roomId}/messages`);
      if (!res.ok || !active) return;
      const json = (await res.json()) as {
        messages: RoomMessage[];
        profiles: Record<string, { display_name: string; color: string }>;
      };
      setMessages(json.messages);
      setProfiles(json.profiles);
    })();

    const channel = supabase
      .channel(`room:${roomId}:chat`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'room_messages',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const msg = payload.new as RoomMessage;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'room_messages',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const updated = payload.new as RoomMessage;
          if (updated.deleted_at) {
            setMessages((prev) => prev.filter((m) => m.id !== updated.id));
          }
        },
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId, supabase]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/rooms/${roomId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: trimmed }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Could not send message');
        return;
      }
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const deleteMessage = async (messageId: number) => {
    const res = await fetch(`/api/rooms/${roomId}/messages/${messageId}`, { method: 'DELETE' });
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  };

  const reportMessage = async (msg: RoomMessage) => {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId,
        targetUserId: msg.user_id,
        messageId: msg.id,
        reason: 'Reported inappropriate chat message',
      }),
    });
    if (res.ok) toast.success('Message reported to room owner');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h3 className="label-mono">Silent Room Chat</h3>
        <div className="flex items-center gap-1">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="hover:bg-surface-2 rounded px-1.5 py-0.5 text-sm transition-transform hover:scale-110"
              title={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {NUDGES.map((nudge) => (
          <button
            key={nudge}
            type="button"
            onClick={() => void sendMessage(`👋 ${nudge}`)}
            className="border-border bg-surface-2 text-muted hover:border-accent/40 hover:text-fg inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-colors"
          >
            <Sparkles className="text-accent size-3" />
            {nudge}
          </button>
        ))}
      </div>

      <div className="border-border/50 bg-bg/40 max-h-52 space-y-2 overflow-y-auto rounded-lg border p-2.5">
        {messages.length === 0 ? (
          <p className="text-muted py-4 text-center text-xs">
            Say hi silently during focus blocks!
          </p>
        ) : (
          messages.map((m) => {
            const author = profiles[m.user_id]?.display_name || 'Member';
            const canDelete = m.user_id === currentUserId || isOwner;
            return (
              <div key={m.id} className="group flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-accent font-semibold">{author}</span>{' '}
                  <span className="text-muted text-[10px]">{relativeTime(m.created_at)}</span>
                  <p className="text-fg/90 break-words">{m.body}</p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void deleteMessage(m.id)}
                      aria-label="Delete message"
                      className="text-muted hover:text-danger rounded p-1"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  )}
                  {m.user_id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => void reportMessage(m)}
                      aria-label="Report message"
                      className="text-muted hover:text-warn rounded p-1"
                    >
                      <Flag className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(draft);
        }}
        className="flex gap-1.5"
      >
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message the room..."
          maxLength={2000}
          className="h-9 text-xs"
        />
        <Button
          type="submit"
          size="icon-sm"
          variant="primary"
          disabled={sending || !draft.trim()}
          aria-label="Send message"
          className="h-9 w-9 shrink-0"
        >
          <Send className="size-3.5" />
        </Button>
      </form>
    </div>
  );
}
