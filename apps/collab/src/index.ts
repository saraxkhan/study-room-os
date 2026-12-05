import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import { Server } from '@hocuspocus/server';
import { Database } from '@hocuspocus/extension-database';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { authenticate } from './auth.js';
import {
  checkDocumentSize,
  compactYjsState,
  decodeBytea,
  encodeBytea,
  parseDocumentName,
} from './persistence.js';

const env = z
  .object({
    COLLAB_PORT: z.coerce.number().int().positive().default(1234),
    PORT: z.coerce.number().int().positive().optional(), // many hosts inject PORT
    SUPABASE_URL: z.string().url(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  })
  .safeParse(process.env);

if (!env.success) {
  const missing = env.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`[collab] Invalid environment variables:\n${missing}\nSee .env.example`);
  process.exit(1);
}

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env.data;
const port = env.data.PORT ?? env.data.COLLAB_PORT;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const server = Server.configure({
  name: 'study-room-collab',
  port,
  debounce: 2000,
  maxDebounce: 10000,
  quiet: true,

  async onRequest({ request, response }) {
    if (request.url === '/health' || request.url === '/') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ ok: true, service: 'collab', uptime: process.uptime() }));
      // Throwing null tells Hocuspocus the request is handled.
      throw null;
    }
  },

  // `token` = the user's Supabase access token, passed from the client provider
  async onAuthenticate({ token, documentName }) {
    const { roomId } = parseDocumentName(documentName);
    const user = await authenticate(supabase, token, roomId);
    return { user };
  },

  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        const { roomId, name } = parseDocumentName(documentName);
        const { data, error } = await supabase
          .from('room_documents')
          .select('state')
          .eq('room_id', roomId)
          .eq('name', name)
          .maybeSingle();
        if (error) {
          console.error('[collab] fetch failed', documentName, error.message);
          throw error;
        }
        return data ? decodeBytea(data.state as string) : null;
      },
      store: async ({ documentName, state }) => {
        const { roomId, name } = parseDocumentName(documentName);
        const compacted = compactYjsState(state);
        const sizeStatus = checkDocumentSize(compacted.byteLength);
        if (sizeStatus === 'warn') {
          console.warn(
            `[collab] document ${documentName} exceeded 512 KB (${compacted.byteLength} bytes)`,
          );
        } else if (sizeStatus === 'critical') {
          console.error(
            `[collab] document ${documentName} exceeded 2 MB ceiling (${compacted.byteLength} bytes)`,
          );
        }
        const { error } = await supabase.from('room_documents').upsert({
          room_id: roomId,
          name,
          state: encodeBytea(compacted),
          updated_at: new Date().toISOString(),
        });
        if (error) console.error('[collab] store failed', documentName, error.message);
      },
    }),
  ],
});

server.listen().then(() => {
  console.log(`[collab] Hocuspocus listening on :${port}`);
});

const shutdown = async () => {
  console.log('[collab] shutting down, flushing documents...');
  await server.destroy();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
