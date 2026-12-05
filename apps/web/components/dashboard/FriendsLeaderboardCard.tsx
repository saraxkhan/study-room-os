'use client';

import { useCallback, useEffect, useState } from 'react';
import { EyeOff, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/lib/i18n/I18nProvider';
import type { LeaderboardEntry } from '@/lib/supabase/types';

export function FriendsLeaderboardCard({ initialOptedIn }: { initialOptedIn: boolean }) {
  const { t } = useT();
  const [optedIn, setOptedIn] = useState(initialOptedIn);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(initialOptedIn);
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leaderboard');
      if (!res.ok) return;
      const json = (await res.json()) as { optedIn: boolean; entries: LeaderboardEntry[] };
      setOptedIn(json.optedIn);
      setEntries(json.entries ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (optedIn) {
      void load();
    }
  }, [optedIn, load]);

  const toggleOptIn = async (next: boolean) => {
    setToggling(true);
    try {
      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leaderboard_opt_in: next }),
      });
      if (!res.ok) throw new Error('Update failed');
      setOptedIn(next);
      if (next) {
        await load();
        toast.success('Joined friends-only weekly leaderboard');
      } else {
        setEntries([]);
        toast.success('Hidden from weekly leaderboard');
      }
    } catch {
      toast.error('Could not update leaderboard preference');
    } finally {
      setToggling(false);
    }
  };

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="text-warn size-4" />
          <h2 className="label-mono">
            {t('dashboard.leaderboardTitle', 'Friends Weekly Leaderboard')}
          </h2>
        </div>
        {optedIn ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={toggling}
            onClick={() => void toggleOptIn(false)}
            className="h-7 gap-1.5 px-2 text-xs"
          >
            <EyeOff className="size-3.5" />
            {t('dashboard.leaderboardOptOut', 'Hide')}
          </Button>
        ) : null}
      </div>

      {!optedIn ? (
        <div className="border-border/60 bg-surface-2 space-y-3 rounded-lg border p-3.5">
          <p className="text-muted text-xs">
            {t(
              'dashboard.leaderboardDesc',
              'Private and friends-only. Opt out anytime with zero penalty.',
            )}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={toggling}
            onClick={() => void toggleOptIn(true)}
          >
            {t('dashboard.leaderboardOptIn', 'Join Opt-In Leaderboard')}
          </Button>
        </div>
      ) : loading ? (
        <p className="text-muted text-xs">Loading friends leaderboard...</p>
      ) : entries.length === 0 ? (
        <p className="text-muted text-xs">
          {t(
            'dashboard.leaderboardEmpty',
            'Friends who opt in will appear here with weekly focus hours.',
          )}
        </p>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry, idx) => {
            const hrs = (entry.weekly_focus_seconds / 3600).toFixed(1);
            return (
              <li
                key={entry.user_id}
                className="border-border/50 bg-surface-2 flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="text-muted w-4 font-mono text-xs">{idx + 1}.</span>
                  <Avatar
                    name={entry.display_name}
                    color={entry.color}
                    src={entry.avatar_url}
                    frame={entry.avatar_frame}
                    size={26}
                  />
                  <span className="text-fg truncate text-sm font-medium">{entry.display_name}</span>
                </div>
                <Badge tone={idx === 0 ? 'accent' : 'neutral'}>{hrs}h</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
