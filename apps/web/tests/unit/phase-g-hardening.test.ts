import { describe, expect, it } from 'vitest';
import { scrubPii } from '@/lib/logger';
import { buildScrubbedErrorPayload, reportError } from '@/lib/telemetry/errorReporter';
import { collabHttpHealthUrl, computeBackoffDelay } from '@/lib/retry';

describe('Phase G — Structured logger, Sentry scrubber & reconnect backoff', () => {
  it('redacts tokens, secrets, transcripts, emails, and audio metadata from logs', () => {
    const cleaned = scrubPii({
      userId: 'u-123',
      access_token: 'secret-jwt-value',
      authorization: 'Bearer xyz',
      transcript: 'private speech segment',
      email: 'student@example.edu',
      nested: { note: 'Contact help@university.org for info', apiKey: '12345' },
    }) as Record<string, unknown>;

    expect(cleaned.userId).toBe('u-123');
    expect(cleaned.access_token).toBe('[redacted]');
    expect(cleaned.authorization).toBe('[redacted]');
    expect(cleaned.transcript).toBe('[redacted]');
    expect(cleaned.email).toBe('[redacted]');
    expect((cleaned.nested as Record<string, unknown>).apiKey).toBe('[redacted]');
    expect((cleaned.nested as Record<string, unknown>).note).toBe(
      'Contact [redacted-email] for info',
    );
  });

  it('scrubs PII in error payloads and safely no-ops when Sentry DSN is unset', async () => {
    delete process.env.SENTRY_DSN;
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
    const payload = buildScrubbedErrorPayload(new Error('Failed for alice@domain.com'), {
      token: 'abc',
      roomId: 'r-1',
    });
    expect(payload.message).toBe('Failed for [redacted-email]');
    expect((payload.context as Record<string, unknown>).token).toBe('[redacted]');
    expect(await reportError(new Error('test'))).toBe(false);
  });

  it('computes bounded exponential backoff with jitter and derives collab health URL', () => {
    expect(computeBackoffDelay(0, 1000, 30_000, 0.2, () => 0.5)).toBe(1000);
    expect(computeBackoffDelay(3, 1000, 30_000, 0.2, () => 1)).toBe(9600);
    expect(computeBackoffDelay(10, 1000, 30_000, 0, () => 0.5)).toBe(30_000);
    expect(collabHttpHealthUrl('wss://collab.example.com')).toBe(
      'https://collab.example.com/health',
    );
    expect(collabHttpHealthUrl('ws://localhost:1234')).toBe('http://localhost:1234/health');
  });
});
