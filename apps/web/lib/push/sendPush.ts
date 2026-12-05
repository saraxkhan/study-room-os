import 'server-only';
import * as webpush from 'web-push';
import type { SupabaseClient } from '@supabase/supabase-js';
import { serverEnv } from '@/lib/env.server';
import type { Database } from '@/lib/supabase/types';

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

function isInQuietHours(
  quietStart: number | null,
  quietEnd: number | null,
  timeZone: string,
  now = new Date(),
): boolean {
  if (quietStart === null || quietEnd === null) return false;
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now);
    const hour = Number.parseInt(hourStr, 10) % 24;
    if (quietStart === quietEnd) return false;
    if (quietStart < quietEnd) {
      return hour >= quietStart && hour < quietEnd;
    }
    // Wraps midnight (e.g., 22 -> 07)
    return hour >= quietStart || hour < quietEnd;
  } catch {
    return false;
  }
}

/**
 * Sends a Web Push notification to all active subscriptions for `userId`,
 * respecting quiet hours & per-room mute preferences, and deleting expired (410) rows.
 */
export async function sendPushToUser(
  admin: SupabaseClient<Database>,
  userId: string,
  payload: PushPayload,
  options?: { roomId?: string; category?: 'invite' | 'reminder' | 'friend' },
): Promise<{ sent: number; skipped: boolean }> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = serverEnv.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    return { sent: 0, skipped: true };
  }

  const [{ data: profile }, { data: prefs }, { data: subs }] = await Promise.all([
    admin.from('profiles').select('timezone').eq('id', userId).maybeSingle(),
    admin.from('notification_prefs').select('*').eq('user_id', userId).maybeSingle(),
    admin.from('push_subscriptions').select('*').eq('user_id', userId),
  ]);

  if (!subs || subs.length === 0) return { sent: 0, skipped: true };

  if (prefs) {
    if (options?.category === 'invite' && !prefs.invites_enabled) return { sent: 0, skipped: true };
    if (options?.category === 'reminder' && !prefs.reminders_enabled)
      return { sent: 0, skipped: true };
    if (options?.category === 'friend' && !prefs.friends_enabled) return { sent: 0, skipped: true };
    if (options?.roomId && prefs.muted_room_ids.includes(options.roomId)) {
      return { sent: 0, skipped: true };
    }
    if (isInQuietHours(prefs.quiet_start_hour, prefs.quiet_end_hour, profile?.timezone || 'UTC')) {
      return { sent: 0, skipped: true };
    }
  }

  webpush.setVapidDetails(serverEnv.VAPID_SUBJECT, publicKey, privateKey);

  let sent = 0;
  const bodyStr = JSON.stringify(payload);

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        bodyStr,
      );
      sent++;
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await admin.from('push_subscriptions').delete().eq('id', sub.id);
      } else {
        console.warn('[push] delivery error for user', userId, statusCode ?? err);
      }
    }
  }

  return { sent, skipped: false };
}

export { isInQuietHours };
