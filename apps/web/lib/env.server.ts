import 'server-only';
import { z } from 'zod';
import { formatEnvError } from './env';

/**
 * Server-only env. Importing this from a client component fails the build
 * thanks to `server-only`. AI / LiveKit keys are optional so the app can run
 * with those features disabled (routes return 503 with a clear message).
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  LIVEKIT_API_KEY: z.string().optional(),
  LIVEKIT_API_SECRET: z.string().optional(),
  OPENAI_API_KEY: z.string().min(1),
  GEMINI_API_KEY: z.string().min(1),
  TRANSCRIBE_MODEL: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().min(1),
});

const empty = (v: string | undefined) => (v && v.trim() !== '' ? v : undefined);

const parsed = serverSchema.safeParse({
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  LIVEKIT_API_KEY: empty(process.env.LIVEKIT_API_KEY),
  LIVEKIT_API_SECRET: empty(process.env.LIVEKIT_API_SECRET),
  OPENAI_API_KEY: empty(process.env.OPENAI_API_KEY),
  GEMINI_API_KEY: empty(process.env.GEMINI_API_KEY),
  TRANSCRIBE_MODEL: empty(process.env.TRANSCRIBE_MODEL),
  ANTHROPIC_API_KEY: empty(process.env.ANTHROPIC_API_KEY),
  AI_MODEL: empty(process.env.AI_MODEL),
});

if (!parsed.success) {
  throw new Error(formatEnvError(parsed.error, 'server'));
}

export const serverEnv = parsed.data;
