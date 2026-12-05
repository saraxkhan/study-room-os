'use client';

import { Award } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ACHIEVEMENTS } from '@/lib/gamification/achievements';
import { levelForXp } from '@/lib/gamification/xp';
import { useT } from '@/lib/i18n/I18nProvider';

export function AchievementsCard({ xp, unlockedIds }: { xp: number; unlockedIds: string[] }) {
  const { t } = useT();
  const lvl = levelForXp(xp);
  const unlockedSet = new Set(unlockedIds);

  return (
    <section className="panel space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="text-accent size-4" />
          <h2 className="label-mono">{t('dashboard.achievements', 'Achievements')}</h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="accent">Level {lvl.level}</Badge>
          <span className="text-muted font-mono text-xs">{xp} XP</span>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="bg-surface-2 h-2 w-full overflow-hidden rounded-full">
          <div
            className="bg-accent h-full rounded-full transition-all"
            style={{ width: `${lvl.progressPct}%` }}
          />
        </div>
        <p className="text-muted text-[11px]">
          {lvl.xpIntoLevel} / {lvl.xpForNextLevel} XP to Level {lvl.level + 1}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = unlockedSet.has(a.id);
          return (
            <div
              key={a.id}
              className={`rounded-lg border p-2.5 transition-colors ${
                unlocked
                  ? 'border-accent/40 bg-accent-soft/40'
                  : 'border-border/50 bg-surface-2/40 opacity-60'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-base" aria-hidden="true">
                  {a.icon}
                </span>
                <p className="text-fg truncate text-xs font-semibold">{a.title}</p>
              </div>
              <p className="text-muted mt-1 line-clamp-2 text-[11px] leading-snug">
                {a.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
