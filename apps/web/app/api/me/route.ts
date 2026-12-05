import { NextResponse } from 'next/server';
import { z } from 'zod';
import { badRequest, parseJson, route } from '@/lib/api';
import { requireUser } from '@/lib/auth/requireMember';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidTimezone, validateHandle } from '@/lib/safety/moderation';
import type { NotificationPrefs, Profile } from '@/lib/supabase/types';

const PatchBody = z.object({
  display_name: z.string().trim().min(1).max(60).optional(),
  handle: z.string().trim().min(3).max(30).nullable().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  bio: z.string().trim().max(280).nullable().optional(),
  pronouns: z.string().trim().max(32).nullable().optional(),
  study_tags: z.array(z.string().trim().min(1).max(24)).max(10).optional(),
  show_activity: z.boolean().optional(),
  weekly_goal_minutes: z.number().int().min(30).max(10080).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  avatar_url: z.string().url().nullable().optional(),
  leaderboard_opt_in: z.boolean().optional(),
  theme_pref: z.enum(['dark', 'light', 'warm']).optional(),
  accent_pref: z.enum(['indigo', 'emerald', 'amber', 'rose', 'cyan']).optional(),
  avatar_frame: z.enum(['none', 'aurora', 'gold', 'emerald']).optional(),
  locale: z.enum(['en', 'hi']).optional(),
  onboarding_completed: z.boolean().optional(),
  notification_prefs: z
    .object({
      invites_enabled: z.boolean().optional(),
      reminders_enabled: z.boolean().optional(),
      friends_enabled: z.boolean().optional(),
      quiet_start_hour: z.number().int().min(0).max(23).nullable().optional(),
      quiet_end_hour: z.number().int().min(0).max(23).nullable().optional(),
    })
    .optional(),
});

export const GET = route(async () => {
  const { user, supabase } = await requireUser();
  const [{ data: profile }, { data: prefs }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('notification_prefs').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  return NextResponse.json({
    profile: profile ?? null,
    prefs: prefs ?? null,
    isAnonymous: Boolean(user.is_anonymous),
    email: user.email ?? null,
  });
});

export const PATCH = route(async (req) => {
  const { user, supabase } = await requireUser();
  const body = await parseJson(req, PatchBody);

  const profileUpdates: Partial<Profile> = {};
  if (body.display_name !== undefined) {
    profileUpdates.display_name = body.display_name;
    profileUpdates.name_set = true;
  }
  if (body.handle !== undefined) {
    if (body.handle === null) {
      profileUpdates.handle = null;
    } else {
      const check = validateHandle(body.handle);
      if (!check.ok) throw badRequest(check.error);
      profileUpdates.handle = check.handle;
    }
  }
  if (body.timezone !== undefined) {
    if (!isValidTimezone(body.timezone)) {
      throw badRequest('Invalid IANA timezone');
    }
    profileUpdates.timezone = body.timezone;
  }
  if (body.bio !== undefined) profileUpdates.bio = body.bio;
  if (body.pronouns !== undefined) profileUpdates.pronouns = body.pronouns;
  if (body.study_tags !== undefined) profileUpdates.study_tags = body.study_tags;
  if (body.show_activity !== undefined) profileUpdates.show_activity = body.show_activity;
  if (body.weekly_goal_minutes !== undefined) {
    profileUpdates.weekly_goal_minutes = body.weekly_goal_minutes;
  }
  if (body.color !== undefined) profileUpdates.color = body.color;
  if (body.avatar_url !== undefined) profileUpdates.avatar_url = body.avatar_url;
  if (body.leaderboard_opt_in !== undefined) {
    profileUpdates.leaderboard_opt_in = body.leaderboard_opt_in;
  }
  if (body.theme_pref !== undefined) profileUpdates.theme_pref = body.theme_pref;
  if (body.accent_pref !== undefined) profileUpdates.accent_pref = body.accent_pref;
  if (body.avatar_frame !== undefined) profileUpdates.avatar_frame = body.avatar_frame;
  if (body.locale !== undefined) profileUpdates.locale = body.locale;
  if (body.onboarding_completed !== undefined) {
    profileUpdates.onboarding_completed = body.onboarding_completed;
  }

  let updatedProfile: Profile | null = null;
  if (Object.keys(profileUpdates).length > 0) {
    const { data, error } = await supabase
      .from('profiles')
      .update(profileUpdates)
      .eq('id', user.id)
      .select('*')
      .single();
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'That handle is already taken' }, { status: 409 });
      }
      throw error;
    }
    updatedProfile = data;
  }

  let updatedPrefs: NotificationPrefs | null = null;
  if (body.notification_prefs) {
    const { data, error } = await supabase
      .from('notification_prefs')
      .upsert(
        {
          user_id: user.id,
          ...body.notification_prefs,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single();
    if (error) throw error;
    updatedPrefs = data;
  }

  return NextResponse.json({ profile: updatedProfile, prefs: updatedPrefs });
});

export const DELETE = route(async () => {
  const { user } = await requireUser();
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw error;
  return NextResponse.json({ deleted: true });
});
