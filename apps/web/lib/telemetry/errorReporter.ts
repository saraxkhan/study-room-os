import { scrubPii } from '@/lib/logger';

export function buildScrubbedErrorPayload(err: unknown, context?: Record<string, unknown>) {
  const message =
    err instanceof Error ? (scrubPii(err.message) as string) : String(scrubPii(String(err)));
  return {
    message,
    name: err instanceof Error ? err.name : 'Error',
    context: context ? scrubPii(context) : undefined,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Sends a scrubbed error event to Sentry's Store API if NEXT_PUBLIC_SENTRY_DSN or SENTRY_DSN is set.
 * Safe no-op when unconfigured so local dev and $0 deploys run with zero external noise.
 */
export async function reportError(
  err: unknown,
  context?: Record<string, unknown>,
): Promise<boolean> {
  const payload = buildScrubbedErrorPayload(err, context);
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return false;

  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    const publicKey = parsed.username;
    if (!projectId || !publicKey) return false;

    const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
    await fetch(storeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=study-room-os/1.0`,
      },
      body: JSON.stringify({
        platform: 'javascript',
        level: 'error',
        message: `${payload.name}: ${payload.message}`,
        extra: payload.context,
      }),
    });
    return true;
  } catch {
    return false;
  }
}
