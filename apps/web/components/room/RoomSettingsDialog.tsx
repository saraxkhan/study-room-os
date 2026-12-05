'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, RefreshCw, Trash2, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Room, RoomVisibility } from '@/lib/supabase/types';

export type RoomMemberInfo = {
  user_id: string;
  role: 'owner' | 'member';
  profiles: { id: string; display_name: string } | null;
};

export function RoomSettingsDialog({
  room,
  open,
  onOpenChange,
  onRoomUpdated,
}: {
  room: Room;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRoomUpdated: (room: Room) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(room.name);
  const [focusMinutes, setFocusMinutes] = useState(Math.round(room.focus_seconds / 60));
  const [breakMinutes, setBreakMinutes] = useState(Math.round(room.break_seconds / 60));
  const [focusMode, setFocusMode] = useState(room.focus_mode);
  const [transcriptionAllowed, setTranscriptionAllowed] = useState(room.transcription_allowed);
  const [visibility, setVisibility] = useState<RoomVisibility>(room.visibility);
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = useState(room.weekly_goal_minutes);
  const [requireCardApproval, setRequireCardApproval] = useState(room.require_card_approval);
  const [emoji, setEmoji] = useState(room.emoji || '📚');
  const [bannerColor, setBannerColor] = useState(room.banner_color || '#6366f1');
  const [members, setMembers] = useState<RoomMemberInfo[]>([]);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(room.name);
    setFocusMinutes(Math.round(room.focus_seconds / 60));
    setBreakMinutes(Math.round(room.break_seconds / 60));
    setFocusMode(room.focus_mode);
    setTranscriptionAllowed(room.transcription_allowed);
    setVisibility(room.visibility);
    setWeeklyGoalMinutes(room.weekly_goal_minutes);
    setRequireCardApproval(room.require_card_approval);
    setEmoji(room.emoji || '📚');
    setBannerColor(room.banner_color || '#6366f1');
    setConfirmDelete(false);

    void (async () => {
      try {
        const res = await fetch(`/api/rooms/${room.id}`);
        if (!res.ok) return;
        const json = (await res.json()) as { members?: RoomMemberInfo[] };
        if (json.members) setMembers(json.members);
      } catch {
        // ignore
      }
    })();
  }, [open, room]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          focusSeconds: Math.min(7200, Math.max(60, focusMinutes * 60)),
          breakSeconds: Math.min(3600, Math.max(60, breakMinutes * 60)),
          focusMode,
          transcriptionAllowed,
          visibility,
          weeklyGoalMinutes,
          requireCardApproval,
          emoji: emoji.trim() || '📚',
          bannerColor,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to update room settings');
        return;
      }
      onRoomUpdated(data as Room);
      onOpenChange(false);
      toast.success('Room settings saved');
    } catch {
      toast.error('Network error saving settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateInvite = async () => {
    setRotating(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}/rotate-invite`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to rotate invite link');
        return;
      }
      onRoomUpdated({ ...room, slug: data.slug });
      toast.success('Invite link rotated — old links are now invalid');
    } catch {
      toast.error('Network error rotating link');
    } finally {
      setRotating(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      const res = await fetch(`/api/rooms/${room.id}/members/${userId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Failed to remove member');
        return;
      }
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
      toast.success('Member removed');
    } catch {
      toast.error('Network error removing member');
    }
  };

  const handleBanMember = async (userId: string) => {
    try {
      const res = await fetch(`/api/rooms/${room.id}/ban`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, reason: 'Banned by room owner' }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Failed to ban member');
        return;
      }
      setMembers((prev) => prev.filter((m) => m.user_id !== userId));
      toast.success('Member removed and banned');
    } catch {
      toast.error('Network error banning member');
    }
  };

  const handleDeleteRoom = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Failed to delete room');
        setSaving(false);
        return;
      }
      toast.success('Room deleted');
      router.push('/dashboard');
    } catch {
      toast.error('Network error deleting room');
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Room Settings</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-5 pt-2">
          <div className="space-y-2">
            <Label htmlFor="room-name">Room Name</Label>
            <Input
              id="room-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="room-emoji">Room Emoji</Label>
              <Input
                id="room-emoji"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                maxLength={8}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="room-banner">Banner Accent</Label>
              <input
                id="room-banner"
                type="color"
                value={bannerColor}
                onChange={(e) => setBannerColor(e.target.value)}
                className="border-border h-10 w-full cursor-pointer rounded-[var(--radius-md)] border bg-transparent p-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="focus-mins">Focus (minutes)</Label>
              <Input
                id="focus-mins"
                type="number"
                min={1}
                max={120}
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(Number(e.target.value) || 25)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="break-mins">Break (minutes)</Label>
              <Input
                id="break-mins"
                type="number"
                min={1}
                max={60}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value) || 5)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="room-visibility">Visibility</Label>
              <select
                id="room-visibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as RoomVisibility)}
                className="border-border bg-surface-2 text-fg focus:border-accent h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm outline-none"
              >
                <option value="link">Anyone with link</option>
                <option value="friends">Friends only</option>
                <option value="private">Private (invited only)</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="room-goal">Weekly Goal (hours)</Label>
              <Input
                id="room-goal"
                type="number"
                min={1}
                max={168}
                value={Math.max(1, Math.round(weeklyGoalMinutes / 60))}
                onChange={(e) => setWeeklyGoalMinutes((Number(e.target.value) || 5) * 60)}
              />
            </div>
          </div>

          <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-fg text-sm font-medium">Focus mode auto-mute</p>
              <p className="text-muted text-xs">
                Mutes mics during running focus blocks (client-enforced).
              </p>
            </div>
            <Switch checked={focusMode} onCheckedChange={setFocusMode} />
          </div>

          <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-fg text-sm font-medium">Require approval for AI flashcards</p>
              <p className="text-muted text-xs">
                Hold AI-generated cards as drafts in reports until reviewed.
              </p>
            </div>
            <Switch checked={requireCardApproval} onCheckedChange={setRequireCardApproval} />
          </div>

          <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-fg text-sm font-medium">Allow AI transcription</p>
              <p className="text-muted text-xs">
                Allows starting consent-first transcription sessions during breaks.
              </p>
            </div>
            <Switch checked={transcriptionAllowed} onCheckedChange={setTranscriptionAllowed} />
          </div>

          <div className="border-border flex items-center justify-between rounded-lg border p-3">
            <div className="min-w-0 pr-3">
              <p className="text-fg text-sm font-medium">Invite Link</p>
              <p className="text-muted truncate font-mono text-xs">/r/{room.slug}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRotateInvite}
              disabled={rotating}
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              {rotating ? 'Rotating...' : 'Rotate Link'}
            </Button>
          </div>

          {members.length > 0 && (
            <div className="space-y-2">
              <Label>Members ({members.length})</Label>
              <div className="border-border max-h-40 space-y-1.5 overflow-y-auto rounded-lg border p-2">
                {members.map((m) => (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between rounded px-2 py-1 text-sm"
                  >
                    <span className="text-fg truncate">
                      {m.profiles?.display_name || 'Student'}{' '}
                      <span className="text-muted font-mono text-[10px] uppercase">({m.role})</span>
                    </span>
                    {m.role !== 'owner' && (
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMember(m.user_id)}
                          className="text-muted hover:text-fg h-7 px-2 text-xs"
                        >
                          <UserMinus className="mr-1 size-3.5" /> Remove
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleBanMember(m.user_id)}
                          className="text-danger hover:text-danger h-7 px-2 text-xs"
                        >
                          <Ban className="mr-1 size-3.5" /> Ban
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-border flex items-center justify-between border-t pt-4">
            {!confirmDelete ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-danger hover:text-danger"
              >
                <Trash2 className="mr-1.5 size-3.5" /> Delete Room
              </Button>
            ) : (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={handleDeleteRoom}
                disabled={saving}
              >
                Confirm Delete
              </Button>
            )}

            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving || !name.trim()}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
