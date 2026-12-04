import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env.server', () => ({
  serverEnv: {
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    TRANSCRIBE_MODEL: 'whisper-large-v3-turbo',
    AI_MODEL: 'gemini-2.5-flash',
  },
}));

import { MemoryRateLimiter, UpstashRateLimiter } from '@/lib/rateLimit';

describe('MemoryRateLimiter', () => {
  it('allows up to limit within window and throws 429 after', async () => {
    const limiter = new MemoryRateLimiter();
    await limiter.check('k1', 2, 1000, 1000);
    await limiter.check('k1', 2, 1000, 1100);
    await expect(limiter.check('k1', 2, 1000, 1200)).rejects.toMatchObject({ status: 429 });
    // After window expires, succeeds again
    await expect(limiter.check('k1', 2, 1000, 2500)).resolves.toBeUndefined();
  });
});

describe('UpstashRateLimiter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls Upstash REST pipeline and allows when count <= limit', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ result: 2 }, { result: 1 }],
    });
    const limiter = new UpstashRateLimiter('https://redis.example.com', 'tok', mockFetch as never);

    await expect(limiter.check('u1', 3, 60_000, 120_000)).resolves.toBeUndefined();
    expect(mockFetch).toHaveBeenCalledWith(
      'https://redis.example.com/pipeline',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer tok' }),
      }),
    );
  });

  it('throws 429 when Upstash count exceeds limit', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ result: 6 }, { result: 0 }],
    });
    const limiter = new UpstashRateLimiter('https://redis.example.com', 'tok', mockFetch as never);

    await expect(limiter.check('u1', 5, 60_000, 120_000)).rejects.toMatchObject({ status: 429 });
  });

  it('falls back to memory limiter if Upstash errors', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('network down'));
    const limiter = new UpstashRateLimiter('https://redis.example.com', 'tok', mockFetch as never);

    await expect(limiter.check('u1', 1, 60_000, 1000)).resolves.toBeUndefined();
    await expect(limiter.check('u1', 1, 60_000, 1100)).rejects.toMatchObject({ status: 429 });
  });
});
