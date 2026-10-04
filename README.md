# Study Room OS

## Rate Limiting Note

Currently, rate limiting (e.g. in `apps/web/lib/rateLimit.ts`) is implemented using an in-memory `Map`. 

**Limitation:** This in-memory approach is completely fine for a v1 running on a single instance or a persistent process. However, if deployed to a serverless environment (where memory is lost between invocations) or horizontally scaled across multiple instances, the rate limits will not be shared and will effectively reset or be bypassed. For robust multi-instance scaling, this should be migrated to a Redis-based rate limiter (e.g., Upstash).

## Run locally with real keys

To run the application locally with full functionality (including transcription and AI features):
1. Copy `.env.example` to `apps/web/.env.local`.
2. Provide valid API keys for `OPENAI_API_KEY` (for Whisper transcription) and `GEMINI_API_KEY` (for flashcard and report generation). 
3. **Note on Spending Cap**: These AI services are billed by usage. Ensure you set a hard spending cap or billing alert on your OpenAI and Google Cloud (Gemini) accounts to avoid unexpected costs.
4. Run `pnpm dev` from the `apps/web` folder.
