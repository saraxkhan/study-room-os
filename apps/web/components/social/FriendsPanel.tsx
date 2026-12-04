'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Check, Link2, Search, Send, UserMinus, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { relativeTime } from '@/lib/utils';

type FriendRow = {
  id: string;
  status: 'pending' | 'accepted' | 'blocked';
  direction: 'incoming' | 'outgoing';
  peer: {
    id: string;
    display_name: string;
    handle: string | null;
    avatar_url: string | null;
    color: string;
    timezone: string;
    show_activity: boolean;
  } | null;
  presence: {
    status: 'online' | 'studying' | 'away';
    room_id: string | null;
    updated_at: string;
    room_name?: string;
  } | null;
};

type SearchMatch = {
  id: string;
  display_name: string;
  handle: string | null;
  avatar_url: string | null;
  color: string;
};

export function FriendsPanel({ userId }: { userId: string }) {
  const router = useRouter();
  const [friendships, setFriendships] = useState<FriendRow[]>([]);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [invitingId, setInvitingId] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    try {
      const res = await fetch('/api/friends');
      if (!res.ok) return;
      const json = (await res.json()) as { friendships: FriendRow[] };
      setFriendships(json.friendships);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFriends();
    const supabase = createClient();
    const channel = supabase
      .channel(`friends:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_presence' }, () => {
        void loadFriends();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
        void loadFriends();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, loadFriends]);

  const handleSearch = async (val: string) => {
    setQuery(val);
    const cleaned = val.trim().replace(/^@+/, '');
    if (cleaned.length < 2) {
      setMatches([]);
      return;
    }
    const res = await fetch(`/api/friends?handle=${encodeURIComponent(cleaned)}`);
    if (res.ok) {
      const json = (await res.json()) as { results: SearchMatch[] };
      setMatches(json.results);
    }
  };

  const sendRequest = async (targetUserId: string) => {
    const res = await fetch('/api/friends/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error || 'Could not send request');
      return;
    }
    toast.success('Friend request sent');
    setQuery('');
    setMatches([]);
    await loadFriends();
  };

  const respondRequest = async (id: string, action: 'accept' | 'decline' | 'cancel') => {
    const res = await fetch(`/api/friends/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (!res.ok) {
      toast.error('Action failed');
      return;
    }
    toast.success(
      action === 'accept' ? 'Friend added!' : action === 'decline' ? 'Declined' : 'Cancelled',
    );
    await loadFriends();
  };

  const removeFriend = async (id: string) => {
    const res = await fetch(`/api/friends/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Removed');
      await loadFriends();
    }
  };

  const blockUser = async (targetUserId: string) => {
    const res = await fetch('/api/friends/block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId }),
    });
    if (res.ok) {
      toast.success('User blocked');
      await loadFriends();
    }
  };

  const inviteToDuo = async (friendId: string) => {
    setInvitingId(friendId);
    try {
      const res = await fetch('/api/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Invite failed');
        return;
      }
      toast.success(`Invited! Opening ${data.roomName}`);
      router.push(`/room/${data.roomId}`);
    } finally {
      setInvitingId(null);
    }
  };

  const copyFriendLink = async () => {
    const res = await fetch('/api/friends/link', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) {
      toast.error('Failed to create friend link');
      return;
    }
    const url = `${window.location.origin}/f/${data.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Friend link copied (valid 7 days)');
    } catch {
      toast.info(`Friend link: ${url}`);
    }
  };

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const incoming = friendships.filter((f) => f.status === 'pending' && f.direction === 'incoming');
  const outgoing = friendships.filter((f) => f.status === 'pending' && f.direction === 'outgoing');

  return (
    <div className="panel space-y-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Study Friends ({accepted.length})</h2>
          <p className="text-muted text-xs">
            See when friends are studying and start a 1:1 duo room in one tap.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={copyFriendLink}>
          <Link2 className="mr-1.5 size-3.5" /> Share Friend Link
        </Button>
      </div>

      {/* Handle Search */}
      <div className="relative">
        <Search className="text-muted pointer-events-none absolute left-3 top-3 size-4" />
        <Input
          placeholder="Add friend by @handle..."
          value={query}
          onChange={(e) => void handleSearch(e.target.value)}
          className="pl-9"
          aria-label="Search friends by handle"
        />
        {matches.length > 0 && (
          <div className="panel divide-border/50 absolute z-20 mt-1 w-full divide-y p-1 shadow-xl">
            {matches.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 p-2">
                <div className="flex items-center gap-2.5">
                  <Avatar src={m.avatar_url} name={m.display_name} size={28} color={m.color} />
                  <div className="text-xs">
                    <p className="text-fg font-medium">{m.display_name}</p>
                    {m.handle && <p className="text-muted font-mono">@{m.handle}</p>}
                  </div>
                </div>
                <Button size="sm" variant="primary" onClick={() => void sendRequest(m.id)}>
                  <UserPlus className="mr-1 size-3.5" /> Add
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incoming Requests */}
      {incoming.length > 0 && (
        <div className="space-y-2">
          <p className="label-mono">Pending Requests ({incoming.length})</p>
          {incoming.map((req) => (
            <div
              key={req.id}
              className="border-accent/30 bg-accent-soft/20 flex items-center justify-between rounded-lg border p-2.5 text-xs"
            >
              <span className="font-medium">
                {req.peer?.display_name ?? 'Student'}{' '}
                {req.peer?.handle && <span className="text-muted">@{req.peer.handle}</span>}
              </span>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void respondRequest(req.id, 'accept')}
                  className="h-7 px-2"
                >
                  <Check className="size-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void respondRequest(req.id, 'decline')}
                  className="h-7 px-2"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Outgoing Requests */}
      {outgoing.length > 0 && (
        <div className="space-y-1.5">
          <p className="label-mono">Sent Requests</p>
          {outgoing.map((req) => (
            <div
              key={req.id}
              className="border-border/50 text-muted flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
            >
              <span>{req.peer?.display_name ?? 'Student'} (pending)</span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void respondRequest(req.id, 'cancel')}
                className="h-7 px-2 text-xs"
              >
                Cancel
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Accepted Friends */}
      {loading ? (
        <p className="text-muted text-xs">Loading friends...</p>
      ) : accepted.length === 0 ? (
        <p className="text-muted text-xs">
          No friends connected yet. Search by @handle or share your friend link above.
        </p>
      ) : (
        <div className="space-y-2.5">
          {accepted.map((f) => {
            if (!f.peer) return null;
            const pr = f.presence;
            const statusText = !f.peer.show_activity
              ? 'Activity hidden'
              : !pr
                ? 'Offline'
                : pr.status === 'studying'
                  ? `Studying${pr.room_name ? ` in ${pr.room_name}` : ''}`
                  : pr.status === 'online'
                    ? 'Online'
                    : `Last seen ${relativeTime(pr.updated_at)}`;

            return (
              <div
                key={f.id}
                className="border-border/60 bg-surface-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    src={f.peer.avatar_url}
                    name={f.peer.display_name}
                    size={34}
                    color={f.peer.color}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-fg truncate text-sm font-medium">
                        {f.peer.display_name}
                      </span>
                      {pr?.status === 'studying' && (
                        <Badge tone="success" dot pulse>
                          Studying
                        </Badge>
                      )}
                      {pr?.status === 'online' && <Badge tone="cyan">Online</Badge>}
                    </div>
                    <p className="text-muted truncate text-xs">
                      {f.peer.handle ? `@${f.peer.handle} · ` : ''}
                      {statusText}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={invitingId === f.peer.id}
                    onClick={() => void inviteToDuo(f.peer!.id)}
                    className="h-8 text-xs"
                  >
                    <Send className="mr-1 size-3.5" /> Study Together
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title="Remove friend"
                    aria-label="Remove friend"
                    onClick={() => void removeFriend(f.id)}
                  >
                    <UserMinus className="size-3.5" />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title="Block user"
                    aria-label="Block user"
                    onClick={() => void blockUser(f.peer!.id)}
                    className="text-danger hover:text-danger"
                  >
                    <Ban className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
