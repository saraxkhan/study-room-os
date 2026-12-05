export type TopicStat = {
  topic: string;
  total: number;
  mastered: number;
};

export type RetentionPoint = {
  day: string;
  total: number;
  passed: number;
  rate: number;
};

export type AnalyticsSummary = {
  topics: TopicStat[];
  retentionCurve: RetentionPoint[];
  hourlyFocusMinutes: number[]; // length 24 (0..23 UTC)
  recentSessionMinutes: Array<{ label: string; minutes: number }>;
};

export function computeStudyAnalytics(params: {
  cards: Array<{ id: string; topic: string | null }>;
  progress: Array<{ card_id: string; repetitions: number }>;
  reviews: Array<{ grade: number; reviewed_at: string }>;
  focusLogs: Array<{ created_at: string; focus_seconds: number }>;
  sessions: Array<{ started_at: string; ended_at: string | null }>;
}): AnalyticsSummary {
  const masteredIds = new Set(
    params.progress.filter((p) => p.repetitions >= 2).map((p) => p.card_id),
  );
  const topicMap = new Map<string, { total: number; mastered: number }>();
  for (const c of params.cards) {
    const t = c.topic?.trim() || 'General';
    const cur = topicMap.get(t) ?? { total: 0, mastered: 0 };
    cur.total++;
    if (masteredIds.has(c.id)) cur.mastered++;
    topicMap.set(t, cur);
  }
  const topics = Array.from(topicMap.entries())
    .map(([topic, v]) => ({ topic, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const byDay = new Map<string, { total: number; passed: number }>();
  for (const r of params.reviews) {
    const day = r.reviewed_at.slice(0, 10);
    const cur = byDay.get(day) ?? { total: 0, passed: 0 };
    cur.total++;
    if (r.grade >= 3) cur.passed++;
    byDay.set(day, cur);
  }
  const retentionCurve = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([day, v]) => ({
      day,
      total: v.total,
      passed: v.passed,
      rate: Math.round((v.passed / Math.max(1, v.total)) * 100),
    }));

  const hourlyFocusMinutes = Array.from({ length: 24 }, () => 0);
  for (const log of params.focusLogs) {
    const h = new Date(log.created_at).getUTCHours();
    hourlyFocusMinutes[h] = (hourlyFocusMinutes[h] ?? 0) + Math.round(log.focus_seconds / 60);
  }

  const recentSessionMinutes = params.sessions
    .filter((s) => s.ended_at)
    .slice(-10)
    .map((s) => {
      const mins = Math.max(
        1,
        Math.round((Date.parse(s.ended_at!) - Date.parse(s.started_at)) / 60_000),
      );
      return { label: s.started_at.slice(5, 10), minutes: mins };
    });

  return {
    topics,
    retentionCurve,
    hourlyFocusMinutes,
    recentSessionMinutes,
  };
}
