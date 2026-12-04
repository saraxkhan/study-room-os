import 'server-only';
import { tooMany } from '@/lib/api';
import { serverEnv } from '@/lib/env.server';

export interface RateLimiter {
  check(key: string, limit: number, windowMs: number, now?: number): Promise<void>;
}

/**
 * In-memory sliding-window limiter for local development and single-instance deployments.
 */
export class MemoryRateLimiter implements RateLimiter {
  private buckets = new Map<string, number[]>();

  async check(key: string, limit: number, windowMs: number, now = Date.now()): Promise<void> {
    const hits = (this.buckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (hits.length >= limit) {
      this.buckets.set(key, hits);
      throw tooMany();
    }
    hits.push(now);
    this.buckets.set(key, hits);

    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets) {
        if (v.every((t) => now - t >= windowMs)) this.buckets.delete(k);
      }
    }
  }
}

/**
 * Upstash Redis REST fixed-window limiter (atomic INCR + PEXPIRE pipeline).
 * Falls back to an in-memory limiter if Upstash is temporarily unreachable.
 */
export class UpstashRateLimiter implements RateLimiter {
  private fallback = new MemoryRateLimiter();

  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async check(key: string, limit: number, windowMs: number, now = Date.now()): Promise<void> {
    const bucket = Math.floor(now / windowMs);
    const redisKey = `rl:${key}:${bucket}`;
    const endpoint = `${this.url.replace(/\/$/, '')}/pipeline`;

    try {
      const res = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PEXPIRE', redisKey, windowMs, 'NX'],
        ]),
      });

      if (!res.ok) {
        console.warn(`[rateLimit] Upstash HTTP ${res.status}; falling back to memory limiter`);
        return this.fallback.check(key, limit, windowMs, now);
      }

      const data = (await res.json()) as Array<{ result?: number; error?: string }>;
      const count = Number(data?.[0]?.result ?? 0);
      if (count > limit) {
        throw tooMany();
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'HttpError') throw err;
      // Re-throw rate limit errors (status 429)
      if ((err as { status?: number })?.status === 429) throw err;
      console.warn('[rateLimit] Upstash request failed; falling back to memory limiter');
      return this.fallback.check(key, limit, windowMs, now);
    }
  }
}

let activeLimiter: RateLimiter | undefined;

export function getRateLimiter(): RateLimiter {
  if (!activeLimiter) {
    if (serverEnv.UPSTASH_REDIS_REST_URL && serverEnv.UPSTASH_REDIS_REST_TOKEN) {
      activeLimiter = new UpstashRateLimiter(
        serverEnv.UPSTASH_REDIS_REST_URL,
        serverEnv.UPSTASH_REDIS_REST_TOKEN,
      );
    } else {
      activeLimiter = new MemoryRateLimiter();
    }
  }
  return activeLimiter;
}

export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<void> {
  return getRateLimiter().check(key, limit, windowMs, now);
}
