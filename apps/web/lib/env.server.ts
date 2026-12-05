import 'server-only';
import { z } from 'zod';
import { formatEnvError } from './env';

/**
 * Server-only env. Importing this from a client component fails the build
 * thanks to `server-only`. AI, LiveKit, Push, and Upstash keys are optional so
 * the app boots and degrades gracefully.
 */
const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  LIVEKIT_API_KEY: z.string().min(1).optional(),
  LIVEKIT_API_SECRET: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  TRANSCRIBE_MODEL: z.string().min(1).default('whisper-large-v3-turbo'),
  AI_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  AI_PROVIDER: z.enum(['gemini', 'groq', 'openai', 'anthropic']).default('gemini'),
  GROQ_LLM_MODEL: z.string().min(1).default('llama-3.3-70b-versatile'),
  AI_DAILY_USER_CAP: z.coerce.number().int().positive().default(25),
  AI_DAILY_ROOM_CAP: z.coerce.number().int().positive().default(40),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  VAPID_PRIVATE_KEY: z.string().min(1).optional(),
  VAPID_SUBJECT: z.string().min(1).default('mailto:support@studyroomos.app'),
  CRON_SECRET: z.string().min(1).optional(),
});

const empty = (v: string | undefined) => (v && v.trim() !== '' ? v : undefined);

const parsed = serverSchema.safeParse({
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  LIVEKIT_API_KEY: empty(process.env.LIVEKIT_API_KEY),
  LIVEKIT_API_SECRET: empty(process.env.LIVEKIT_API_SECRET),
  GROQ_API_KEY: empty(process.env.GROQ_API_KEY),
  GEMINI_API_KEY: empty(process.env.GEMINI_API_KEY),
  OPENAI_API_KEY: empty(process.env.OPENAI_API_KEY),
  ANTHROPIC_API_KEY: empty(process.env.ANTHROPIC_API_KEY),
  TRANSCRIBE_MODEL: empty(process.env.TRANSCRIBE_MODEL),
  AI_MODEL: empty(process.env.AI_MODEL),
  AI_PROVIDER: empty(process.env.AI_PROVIDER),
  GROQ_LLM_MODEL: empty(process.env.GROQ_LLM_MODEL),
  AI_DAILY_USER_CAP: empty(process.env.AI_DAILY_USER_CAP),
  AI_DAILY_ROOM_CAP: empty(process.env.AI_DAILY_ROOM_CAP),
  UPSTASH_REDIS_REST_URL: empty(process.env.UPSTASH_REDIS_REST_URL),
  UPSTASH_REDIS_REST_TOKEN: empty(process.env.UPSTASH_REDIS_REST_TOKEN),
  VAPID_PRIVATE_KEY: empty(process.env.VAPID_PRIVATE_KEY),
  VAPID_SUBJECT: empty(process.env.VAPID_SUBJECT),
  CRON_SECRET: empty(process.env.CRON_SECRET),
});

if (!parsed.success) {
  throw new Error(formatEnvError(parsed.error, 'server'));
}

export const serverEnv = parsed.data;

export function getCapabilities() {
  return {
    voice: Boolean(
      serverEnv.LIVEKIT_API_KEY &&
      serverEnv.LIVEKIT_API_SECRET &&
      empty(process.env.NEXT_PUBLIC_LIVEKIT_URL),
    ),
    transcription: Boolean(serverEnv.GROQ_API_KEY),
    reports: Boolean(
      serverEnv.GEMINI_API_KEY ||
      serverEnv.GROQ_API_KEY ||
      serverEnv.OPENAI_API_KEY ||
      serverEnv.ANTHROPIC_API_KEY,
    ),
    push: Boolean(empty(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) && serverEnv.VAPID_PRIVATE_KEY),
  };
}
