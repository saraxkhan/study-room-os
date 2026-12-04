import { z } from 'zod';

/**
 * Public env (safe for the browser). Next inlines NEXT_PUBLIC_* at build time,
 * so each one must be referenced explicitly.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_COLLAB_WS_URL: z.string().url().default('ws://localhost:1234'),
  NEXT_PUBLIC_LIVEKIT_URL: z.string().url().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_WHITEBOARD: z.enum(['tldraw', 'fallback']).default('tldraw'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1).optional(),
});

function format(error: z.ZodError, scope: string) {
  const lines = error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  return `[env] Invalid ${scope} environment variables:\n${lines}\nCopy .env.example to apps/web/.env.local and fill it in.`;
}

const empty = (v: string | undefined) => (v && v.trim() !== '' ? v : undefined);

const parsed = publicSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_COLLAB_WS_URL: empty(process.env.NEXT_PUBLIC_COLLAB_WS_URL),
  NEXT_PUBLIC_LIVEKIT_URL: empty(process.env.NEXT_PUBLIC_LIVEKIT_URL),
  NEXT_PUBLIC_APP_URL: empty(process.env.NEXT_PUBLIC_APP_URL),
  NEXT_PUBLIC_WHITEBOARD: empty(process.env.NEXT_PUBLIC_WHITEBOARD),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: empty(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
});

if (!parsed.success) {
  throw new Error(format(parsed.error, 'public'));
}

export const publicEnv = parsed.data;
export { format as formatEnvError };
