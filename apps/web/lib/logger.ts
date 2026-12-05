const SENSITIVE_KEY_RE =
  /token|secret|password|authorization|transcript|audio|email|cookie|api_?key/i;

export function scrubPii(input: unknown, depth = 0): unknown {
  if (depth > 5) return '[truncated]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.length > 500) return `${input.slice(0, 120)}...[truncated]`;
    return input.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]');
  }
  if (Array.isArray(input)) {
    return input.slice(0, 20).map((item) => scrubPii(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[redacted]' : scrubPii(v, depth + 1);
    }
    return out;
  }
  return input;
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  console.info(
    JSON.stringify({
      level: 'info',
      event,
      ts: new Date().toISOString(),
      ...(meta ? { meta: scrubPii(meta) } : {}),
    }),
  );
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  console.warn(
    JSON.stringify({
      level: 'warn',
      event,
      ts: new Date().toISOString(),
      ...(meta ? { meta: scrubPii(meta) } : {}),
    }),
  );
}

export function logError(event: string, meta?: Record<string, unknown>): void {
  console.error(
    JSON.stringify({
      level: 'error',
      event,
      ts: new Date().toISOString(),
      ...(meta ? { meta: scrubPii(meta) } : {}),
    }),
  );
}
