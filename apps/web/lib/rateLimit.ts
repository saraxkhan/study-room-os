import 'server-only';
import { tooMany } from '@/lib/api';

/**
 * Tiny in-memory sliding-window limiter. Fine for a single instance (v1).
 * On serverless with many instances, swap for Upstash Redis.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    throw tooMany();
  }
  hits.push(now);
  buckets.set(key, hits);

  // opportunistic cleanup
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t >= windowMs)) buckets.delete(k);
    }
  }
}
