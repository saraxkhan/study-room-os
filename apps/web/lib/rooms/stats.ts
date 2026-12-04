export type FocusLogEntry = {
  user_id: string;
  focus_seconds: number;
};

export type ContributorSummary = {
  user_id: string;
  display_name: string;
  focus_seconds: number;
};

export type RoomStatsSummary = {
  totalFocusSeconds: number;
  sessionsCount: number;
  topContributors: ContributorSummary[];
};

/**
 * Pure aggregation for per-room study statistics from `focus_logs` and `sessions`.
 */
export function aggregateRoomStats(
  logs: FocusLogEntry[],
  sessionsCount: number,
  displayNames: Map<string, string>,
): RoomStatsSummary {
  let totalFocusSeconds = 0;
  const byUser = new Map<string, number>();

  for (const log of logs) {
    const secs = Math.max(0, log.focus_seconds);
    totalFocusSeconds += secs;
    byUser.set(log.user_id, (byUser.get(log.user_id) ?? 0) + secs);
  }

  const topContributors = Array.from(byUser.entries())
    .map(([user_id, focus_seconds]) => ({
      user_id,
      display_name: displayNames.get(user_id) || 'Student',
      focus_seconds,
    }))
    .sort((a, b) => b.focus_seconds - a.focus_seconds)
    .slice(0, 5);

  return { totalFocusSeconds, sessionsCount, topContributors };
}
