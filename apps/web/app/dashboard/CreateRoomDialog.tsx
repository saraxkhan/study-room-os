'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export function CreateRoomDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [focusMode, setFocusMode] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          focusSeconds: Math.min(7200, Math.max(60, focusMinutes * 60)),
          breakSeconds: Math.min(3600, Math.max(60, breakMinutes * 60)),
          focusMode,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to create room');
        setLoading(false);
        return;
      }

      toast.success('Room created');
      setOpen(false);
      setLoading(false);
      setName('');
      router.push(`/room/${data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Network error creating room');
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus className="mr-2 size-4" /> New Room
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a Study Room</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-3">
          <div className="space-y-2">
            <Label htmlFor="name">Room Name</Label>
            <Input
              id="name"
              placeholder="e.g. Physics 101 Study Group"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="create-focus">Focus (min)</Label>
              <Input
                id="create-focus"
                type="number"
                min={1}
                max={120}
                value={focusMinutes}
                onChange={(e) => setFocusMinutes(Number(e.target.value) || 25)}
                disabled={loading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="create-break">Break (min)</Label>
              <Input
                id="create-break"
                type="number"
                min={1}
                max={60}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value) || 5)}
                disabled={loading}
              />
            </div>
          </div>

          <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="text-fg text-sm font-medium">Focus auto-mute</p>
              <p className="text-muted text-xs">Mute mics automatically during focus blocks.</p>
            </div>
            <Switch checked={focusMode} onCheckedChange={setFocusMode} disabled={loading} />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!name.trim() || loading}>
              {loading ? 'Creating...' : 'Create'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
