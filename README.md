# Study Room OS

## Rate Limiting Note

Currently, rate limiting (e.g. in `apps/web/lib/rateLimit.ts`) is implemented using an in-memory `Map`. 

**Limitation:** This in-memory approach is completely fine for a v1 running on a single instance or a persistent process. However, if deployed to a serverless environment (where memory is lost between invocations) or horizontally scaled across multiple instances, the rate limits will not be shared and will effectively reset or be bypassed. For robust multi-instance scaling, this should be migrated to a Redis-based rate limiter (e.g., Upstash).
