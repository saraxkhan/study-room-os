import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ProfileSettingsForm } from '@/components/profile/ProfileSettingsForm';

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/settings');

  let { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (!profile) {
    const admin = createAdminClient();
    const displayName =
      (user.user_metadata?.full_name as string | undefined) ??
      (user.email ? user.email.split('@')[0] : undefined) ??
      'Student';
    await admin
      .from('profiles')
      .upsert(
        { id: user.id, display_name: displayName },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    const { data: retry } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    profile = retry;
  }

  if (!profile) redirect('/login');

  const { data: prefs } = await supabase
    .from('notification_prefs')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <ProfileSettingsForm
      initialProfile={profile}
      initialPrefs={prefs ?? null}
      isAnonymous={Boolean(user.is_anonymous)}
      email={user.email ?? null}
    />
  );
}
