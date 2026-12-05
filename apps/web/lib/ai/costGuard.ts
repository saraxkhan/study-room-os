import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '@/lib/env.server';
import { AiError } from './llm';
import type { Database } from '@/lib/supabase/types';

export class AiQuotaError extends AiError {
  constructor(scope: 'user' | 'room', limit: number) {
    super(
      'provider_error',
      `Daily AI quota exceeded for ${scope} (limit=${limit})`,
      `Daily AI limit (${limit} calls/day for this ${scope}) reached. Try again tomorrow.`,
    );
    this.name = 'AiQuotaError';
  }
}

export async function checkAndRecordAiUsage(
  admin: SupabaseClient<Database>,
  params: { userId: string; roomId?: string; charsCount?: number },
): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  const chars = Math.max(0, params.charsCount ?? 0);

  const scopes: Array<{ key: string; kind: 'user' | 'room'; cap: number }> = [
    { key: `user:${params.userId}`, kind: 'user', cap: serverEnv.AI_DAILY_USER_CAP },
  ];
  if (params.roomId) {
    scopes.push({ key: `room:${params.roomId}`, kind: 'room', cap: serverEnv.AI_DAILY_ROOM_CAP });
  }

  for (const scope of scopes) {
    const { data: existing } = await admin
      .from('ai_usage_daily')
      .select('calls_count, chars_count')
      .eq('scope_key', scope.key)
      .eq('day', day)
      .maybeSingle();

    const currentCalls = existing?.calls_count ?? 0;
    if (currentCalls >= scope.cap) {
      throw new AiQuotaError(scope.kind, scope.cap);
    }

    await admin.from('ai_usage_daily').upsert(
      {
        scope_key: scope.key,
        day,
        calls_count: currentCalls + 1,
        chars_count: (existing?.chars_count ?? 0) + chars,
      },
      { onConflict: 'scope_key,day' },
    );
  }
}
