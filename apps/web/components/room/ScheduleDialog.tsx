'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  buildGoogleCalendarUrl,
  formatTimeInZone,
  formatWeeklyRRule,
  getLocalHourHint,
  WEEKDAY_CODES,
  type WeekdayCode,
} from '@/lib/schedule/recurrence';

type ScheduledItem = {
  id: string;
  title: string;
  starts_at: string;
  duration_minutes: number;
  timezone: string;
  recurrence_rule: string | null;
  occurrences: string[];
  rsvps: Array<{ user_id: string; status: 'going' | 'maybe' | 'declined' }>;
};

type MemberTz = { user_id: string; display_name: string; timezone: string };

export function ScheduleDialog({
  roomId,
  roomName,
  currentUserId,
  userTimezone,
  open,
  onOpenChange,
}: {
  roomId: string;
  roomName: string;
  currentUserId: string;
  userTimezone: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [sessions, setSessions] = useState<ScheduledItem[]>([]);
  const [memberTzs, setMemberTzs] = useState<MemberTz[]>([]);
  const [title, setTitle] = useState('');
  const [localDatetime, setLocalDatetime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [byDays, setByDays] = useState<WeekdayCode[]>(['MO', 'WE']);
  const [saving, setSaving] = useState(false);

  const loadSchedule = useCallback(async () => {
    const res = await fetch(`/api/rooms/${roomId}/schedule`);
    if (!res.ok) return;
    const json = (await res.json()) as {
      sessions: ScheduledItem[];
      memberTimezones: MemberTz[];
    };
    setSessions(json.sessions);
    setMemberTzs(json.memberTimezones);
  }, [roomId]);

  useEffect(() => {
    if (open) void loadSchedule();
  }, [open, loadSchedule]);

  const viewerTz =
    userTimezone !== 'UTC'
      ? userTimezone
      : typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        : 'UTC';

  const previewWarnings =
    localDatetime && memberTzs.length > 0
      ? memberTzs
          .filter((m) => m.user_id !== currentUserId)
          .map((m) => getLocalHourHint(new Date(localDatetime), m.display_name, m.timezone))
          .filter((h): h is string => Boolean(h))
      : [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !localDatetime) return;
    setSaving(true);
    try {
      const startsAtIso = new Date(localDatetime).toISOString();
      const recurrenceRule = repeatWeekly ? formatWeeklyRRule(byDays, 1) : null;
      const res = await fetch(`/api/rooms/${roomId}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          startsAt: startsAtIso,
          durationMinutes,
          timezone: viewerTz,
          recurrenceRule,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Could not schedule session');
        return;
      }
      toast.success('Study session scheduled');
      setTitle('');
      setLocalDatetime('');
      await loadSchedule();
    } finally {
      setSaving(false);
    }
  };

  const sendRsvp = async (id: string, status: 'going' | 'maybe' | 'declined') => {
    const res = await fetch(`/api/schedule/${id}/rsvp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`RSVP: ${status}`);
      await loadSchedule();
    }
  };

  const toggleDay = (d: WeekdayCode) => {
    setByDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="text-accent size-4" /> Schedule Study Sessions
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleCreate} className="border-border space-y-3 rounded-lg border p-4">
          <div className="space-y-1">
            <Label htmlFor="sched-title">Session Title</Label>
            <Input
              id="sched-title"
              placeholder="e.g. Organic Chemistry Review"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="sched-dt">Start ({viewerTz})</Label>
              <Input
                id="sched-dt"
                type="datetime-local"
                value={localDatetime}
                onChange={(e) => setLocalDatetime(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sched-dur">Duration (min)</Label>
              <Input
                id="sched-dur"
                type="number"
                min={15}
                max={480}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 60)}
              />
            </div>
          </div>

          {previewWarnings.length > 0 && (
            <div className="border-warn/40 bg-warn/10 text-warn rounded-md border px-3 py-2 text-xs">
              Heads up: {previewWarnings.join(' · ')}
            </div>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={repeatWeekly}
                onChange={(e) => setRepeatWeekly(e.target.checked)}
                className="accent-accent"
              />
              <span>Repeat weekly</span>
            </label>
            {repeatWeekly && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleDay(code)}
                    className={`rounded border px-2 py-1 font-mono text-[11px] ${
                      byDays.includes(code)
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border text-muted'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? 'Scheduling...' : 'Schedule Session'}
          </Button>
        </form>

        <div className="space-y-3 pt-2">
          <h3 className="label-mono">Upcoming ({sessions.length})</h3>
          {sessions.length === 0 ? (
            <p className="text-muted text-xs">No scheduled sessions yet.</p>
          ) : (
            sessions.map((s) => {
              const nextIso = s.occurrences[0] ?? s.starts_at;
              const myRsvp = s.rsvps.find((r) => r.user_id === currentUserId)?.status;
              const gcalUrl = buildGoogleCalendarUrl({
                title: `${s.title} (${roomName})`,
                details: 'Study Room OS session',
                startsAt: new Date(nextIso),
                durationMinutes: s.duration_minutes,
              });

              return (
                <div
                  key={s.id}
                  className="border-border/60 bg-surface-2 space-y-2 rounded-lg border p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-fg text-sm font-semibold">{s.title}</p>
                      <p className="text-muted">Your time: {formatTimeInZone(nextIso, viewerTz)}</p>
                      {s.timezone !== viewerTz && (
                        <p className="text-muted text-[11px]">
                          Creator ({s.timezone}): {formatTimeInZone(nextIso, s.timezone)}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <a href={`/api/schedule/${s.id}/ics`} download>
                        <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                          <Download className="mr-1 size-3" /> .ics
                        </Button>
                      </a>
                      <a href={gcalUrl} target="_blank" rel="noreferrer">
                        <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                          <ExternalLink className="mr-1 size-3" /> GCal
                        </Button>
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    {(['going', 'maybe', 'declined'] as const).map((status) => (
                      <Button
                        key={status}
                        size="sm"
                        variant={myRsvp === status ? 'primary' : 'ghost'}
                        onClick={() => void sendRsvp(s.id, status)}
                        className="h-7 px-2.5 text-[11px] capitalize"
                      >
                        {status}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
