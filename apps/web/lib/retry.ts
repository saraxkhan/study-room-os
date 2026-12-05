export function computeBackoffDelay(
  attempt: number,
  baseMs = 1000,
  maxMs = 30_000,
  jitterRatio = 0.2,
  random = Math.random,
): number {
  const safeAttempt = Math.max(0, attempt);
  const exp = Math.min(maxMs, baseMs * 2 ** safeAttempt);
  const jitter = exp * jitterRatio * (random() * 2 - 1);
  return Math.max(100, Math.round(exp + jitter));
}

export function collabHttpHealthUrl(wsUrl: string): string {
  try {
    const parsed = new URL(wsUrl);
    parsed.protocol = parsed.protocol === 'wss:' ? 'https:' : 'http:';
    parsed.pathname = '/health';
    parsed.search = '';
    return parsed.toString();
  } catch {
    return 'http://localhost:1234/health';
  }
}
