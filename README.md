# Study Room OS

## Rate Limiting Note

Currently, rate limiting (e.g. in `apps/web/lib/rateLimit.ts`) is implemented using an in-memory `Map`. 

**Limitation:** This in-memory approach is completely fine for a v1 running on a single instance or a persistent process. However, if deployed to a serverless environment (where memory is lost between invocations) or horizontally scaled across multiple instances, the rate limits will not be shared and will effectively reset or be bypassed. For robust multi-instance scaling, this should be migrated to a Redis-based rate limiter (e.g., Upstash).

## Run locally with real keys

To run the application locally with full functionality (including transcription and AI features):
1. Copy `.env.example` to `apps/web/.env.local`.
2. Provide valid API keys for `GROQ_API_KEY` (for Groq Whisper transcription, available on free tier at https://console.groq.com) and `GEMINI_API_KEY` (for flashcard and report generation via Google AI Studio).
3. **Note on Free Tiers**: Groq offers free tier access for Whisper transcription (`whisper-large-v3-turbo`) and Gemini has a generous free tier for developer accounts.
4. Run `pnpm dev` from the root or `apps/web` folder.
