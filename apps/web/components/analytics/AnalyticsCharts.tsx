import type { AnalyticsSummary } from '@/lib/analytics/studyAnalytics';

export function AnalyticsCharts({ data }: { data: AnalyticsSummary }) {
  const maxHour = Math.max(1, ...data.hourlyFocusMinutes);
  const maxSession = Math.max(1, ...data.recentSessionMinutes.map((s) => s.minutes));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Topic Mastery Breakdown */}
      <div className="panel space-y-4 p-5">
        <h2 className="label-mono">Topic Mastery</h2>
        {data.topics.length === 0 ? (
          <p className="text-muted text-sm">No flashcards yet.</p>
        ) : (
          <div className="space-y-3">
            {data.topics.map((t) => {
              const pct = Math.round((t.mastered / Math.max(1, t.total)) * 100);
              return (
                <div key={t.topic} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-fg font-medium">{t.topic}</span>
                    <span className="text-muted font-mono">
                      {t.mastered}/{t.total} ({pct}%)
                    </span>
                  </div>
                  <div className="bg-surface-2 h-2 w-full overflow-hidden rounded-full">
                    <div className="bg-accent h-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Retention Curve */}
      <div className="panel space-y-4 p-5">
        <h2 className="label-mono">Retention Rate (Last 14 Active Days)</h2>
        {data.retentionCurve.length === 0 ? (
          <p className="text-muted text-sm">Review flashcards to track retention over time.</p>
        ) : (
          <div className="flex h-40 items-end gap-2 pt-4">
            {data.retentionCurve.map((pt) => (
              <div key={pt.day} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-muted font-mono text-[10px]">{pt.rate}%</span>
                <div className="bg-surface-2 flex h-24 w-full items-end rounded">
                  <div
                    className="bg-break w-full rounded transition-all"
                    style={{ height: `${pt.rate}%` }}
                    title={`${pt.day}: ${pt.passed}/${pt.total} (${pt.rate}%)`}
                  />
                </div>
                <span className="text-muted font-mono text-[9px]">{pt.day.slice(5)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Best Study Hours (UTC) */}
      <div className="panel space-y-4 p-5">
        <h2 className="label-mono">Focus Minutes by Hour (UTC)</h2>
        <div className="flex h-36 items-end gap-1 pt-4">
          {data.hourlyFocusMinutes.map((mins, hour) => {
            const hPct = Math.round((mins / maxHour) * 100);
            return (
              <div
                key={hour}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${String(hour).padStart(2, '0')}:00 UTC — ${mins}m`}
              >
                <div className="bg-surface-2/60 flex h-24 w-full items-end rounded-t">
                  <div
                    className="bg-cyan w-full rounded-t"
                    style={{ height: `${mins > 0 ? Math.max(8, hPct) : 0}%` }}
                  />
                </div>
                {hour % 4 === 0 && <span className="text-muted font-mono text-[9px]">{hour}h</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Session Length Trends */}
      <div className="panel space-y-4 p-5">
        <h2 className="label-mono">Recent Session Lengths (min)</h2>
        {data.recentSessionMinutes.length === 0 ? (
          <p className="text-muted text-sm">Complete a study session to see duration trends.</p>
        ) : (
          <div className="flex h-36 items-end gap-2 pt-4">
            {data.recentSessionMinutes.map((s, idx) => {
              const pct = Math.round((s.minutes / maxSession) * 100);
              return (
                <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-muted font-mono text-[10px]">{s.minutes}m</span>
                  <div className="bg-surface-2 flex h-24 w-full items-end rounded">
                    <div
                      className="bg-accent w-full rounded"
                      style={{ height: `${Math.max(10, pct)}%` }}
                    />
                  </div>
                  <span className="text-muted font-mono text-[9px]">{s.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
