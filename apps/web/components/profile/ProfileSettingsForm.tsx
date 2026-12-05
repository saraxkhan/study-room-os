'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Globe, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ACHIEVEMENTS } from '@/lib/gamification/achievements';
import { useT } from '@/lib/i18n/I18nProvider';
import type {
  AccentPref,
  AvatarFrame,
  LocalePref,
  NotificationPrefs,
  Profile,
  ThemePref,
} from '@/lib/supabase/types';

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function ProfileSettingsForm({
  initialProfile,
  initialPrefs,
  isAnonymous,
  email,
}: {
  initialProfile: Profile;
  initialPrefs: NotificationPrefs | null;
  isAnonymous: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const { setLocale: setAppLocale, t } = useT();
  const [displayName, setDisplayName] = useState(initialProfile.display_name);
  const [handle, setHandle] = useState(initialProfile.handle ?? '');
  const [timezone, setTimezone] = useState(initialProfile.timezone || 'UTC');
  const [bio, setBio] = useState(initialProfile.bio ?? '');
  const [pronouns, setPronouns] = useState(initialProfile.pronouns ?? '');
  const [tagsInput, setTagsInput] = useState((initialProfile.study_tags ?? []).join(', '));
  const [color, setColor] = useState(initialProfile.color);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialProfile.avatar_url);
  const [showActivity, setShowActivity] = useState(initialProfile.show_activity);
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = useState(initialProfile.weekly_goal_minutes);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(initialProfile.leaderboard_opt_in);
  const [themePref, setThemePref] = useState<ThemePref>(initialProfile.theme_pref ?? 'dark');
  const [accentPref, setAccentPref] = useState<AccentPref>(initialProfile.accent_pref ?? 'indigo');
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrame>(
    initialProfile.avatar_frame ?? 'none',
  );
  const [localePref, setLocalePref] = useState<LocalePref>(initialProfile.locale ?? 'en');

  const [invitesEnabled, setInvitesEnabled] = useState(initialPrefs?.invites_enabled ?? true);
  const [remindersEnabled, setRemindersEnabled] = useState(initialPrefs?.reminders_enabled ?? true);
  const [friendsEnabled, setFriendsEnabled] = useState(initialPrefs?.friends_enabled ?? true);

  const [upgradeEmail, setUpgradeEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (initialProfile.timezone === 'UTC') {
      try {
        const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (detected) setTimezone(detected);
      } catch {
        // keep UTC
      }
    }
  }, [initialProfile.timezone]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Avatar must be 2 MB or smaller');
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${initialProfile.id}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (error) {
        toast.error(error.message || 'Avatar upload failed');
        return;
      }
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      setAvatarUrl(data.publicUrl);
      toast.success('Avatar uploaded — click Save Profile to apply');
    } catch {
      toast.error('Error uploading avatar');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: displayName.trim(),
          handle: handle.trim() ? handle.trim() : null,
          timezone,
          bio: bio.trim() ? bio.trim() : null,
          pronouns: pronouns.trim() ? pronouns.trim() : null,
          study_tags: tags,
          color,
          avatar_url: avatarUrl,
          show_activity: showActivity,
          weekly_goal_minutes: Math.max(30, Math.min(10080, weeklyGoalMinutes)),
          leaderboard_opt_in: leaderboardOptIn,
          theme_pref: themePref,
          accent_pref: accentPref,
          avatar_frame: avatarFrame,
          locale: localePref,
          notification_prefs: {
            invites_enabled: invitesEnabled,
            reminders_enabled: remindersEnabled,
            friends_enabled: friendsEnabled,
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Failed to save profile');
        return;
      }
      document.documentElement.dataset.theme = themePref;
      document.documentElement.dataset.accent = accentPref;
      try {
        localStorage.setItem('sro-theme', themePref);
        localStorage.setItem('sro-accent', accentPref);
      } catch {
        // ignore
      }
      setAppLocale(localePref);
      toast.success('Profile saved');
      router.refresh();
    } catch {
      toast.error('Network error saving profile');
    } finally {
      setSaving(false);
    }
  };

  const handleGuestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeEmail.trim()) return;
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ email: upgradeEmail.trim() });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success('Verification email sent! Confirm it to keep all your rooms and streaks.');
      setUpgradeEmail('');
    } catch {
      toast.error('Failed to initiate account upgrade');
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const res = await fetch('/api/me', { method: 'DELETE' });
      if (!res.ok) {
        toast.error('Failed to delete account');
        return;
      }
      const supabase = createClient();
      await supabase.auth.signOut();
      toast.success('Account deleted');
      router.push('/');
    } catch {
      toast.error('Network error deleting account');
    }
  };

  const timezoneOptions = Array.from(new Set([timezone, ...COMMON_TIMEZONES]));

  return (
    <div className="bg-bg text-fg min-h-dvh">
      <header className="border-border/60 bg-surface border-b">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon-sm" aria-label="Back to dashboard">
                <ArrowLeft className="size-4" />
              </Button>
            </Link>
            <div>
              <p className="label-mono">Account</p>
              <h1 className="text-xl font-bold tracking-tight">Profile &amp; Preferences</h1>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        {isAnonymous && (
          <section className="panel border-accent/40 space-y-3 p-5">
            <h2 className="text-accent text-base font-semibold">Save your progress</h2>
            <p className="text-muted text-xs">
              You&apos;re currently signed in as a guest. Link an email address to keep your rooms,
              flashcards, and streaks across devices.
            </p>
            <form onSubmit={handleGuestUpgrade} className="flex flex-wrap gap-2">
              <Input
                type="email"
                placeholder="you@example.com"
                value={upgradeEmail}
                onChange={(e) => setUpgradeEmail(e.target.value)}
                className="max-w-xs"
                required
              />
              <Button type="submit" variant="primary" size="sm">
                Link Email
              </Button>
            </form>
          </section>
        )}

        <form onSubmit={handleSave} className="panel space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar
              src={avatarUrl}
              name={displayName}
              size={56}
              color={color}
              frame={avatarFrame}
            />
            <div className="space-y-1.5">
              <label className="border-border hover:bg-surface-2 inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium">
                <Upload className="size-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Avatar'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
              <p className="text-muted text-[11px]">
                {email ? `Signed in as ${email}` : 'Guest account'} · Max 2 MB
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="display-name">Display Name</Label>
              <Input
                id="display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="handle">Unique Handle (@username)</Label>
              <Input
                id="handle"
                placeholder="e.g. sara_k"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="timezone">Time Zone</Label>
              <div className="flex gap-2">
                <select
                  id="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="border-border bg-surface-2 text-fg focus:border-accent h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm outline-none"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="Auto-detect timezone"
                  onClick={() => {
                    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
                    if (tz) setTimezone(tz);
                  }}
                >
                  <Globe className="size-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pronouns">Pronouns (optional)</Label>
              <Input
                id="pronouns"
                placeholder="e.g. she/her"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                maxLength={32}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bio">Bio (optional)</Label>
            <Input
              id="bio"
              placeholder="Preparing for finals from two time zones away..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={280}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tags">What I&apos;m studying (comma-separated)</Label>
              <Input
                id="tags"
                placeholder="Algorithms, Linear Algebra, MCAT"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goal">Weekly Focus Goal (hours)</Label>
              <Input
                id="goal"
                type="number"
                min={1}
                max={168}
                value={Math.max(1, Math.round(weeklyGoalMinutes / 60))}
                onChange={(e) => setWeeklyGoalMinutes((Number(e.target.value) || 5) * 60)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Label htmlFor="color">Cursor Color</Label>
            <input
              id="color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="border-border h-9 w-12 cursor-pointer rounded border bg-transparent"
            />
          </div>

          <div className="border-border/50 space-y-3 border-t pt-4">
            <h3 className="label-mono">{t('settings.appearance', 'Appearance & Language')}</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="theme-pref">{t('settings.theme', 'Theme')}</Label>
                <select
                  id="theme-pref"
                  value={themePref}
                  onChange={(e) => {
                    const v = e.target.value as ThemePref;
                    setThemePref(v);
                    document.documentElement.dataset.theme = v;
                  }}
                  className="border-border bg-surface-2 text-fg h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm"
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="warm">Warm Paper</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="accent-pref">{t('settings.accent', 'Accent Color')}</Label>
                <select
                  id="accent-pref"
                  value={accentPref}
                  onChange={(e) => {
                    const v = e.target.value as AccentPref;
                    setAccentPref(v);
                    document.documentElement.dataset.accent = v;
                  }}
                  className="border-border bg-surface-2 text-fg h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm"
                >
                  <option value="indigo">Indigo</option>
                  <option value="emerald">Emerald</option>
                  <option value="amber">Amber</option>
                  <option value="rose">Rose</option>
                  <option value="cyan">Cyan</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="frame-pref">{t('settings.frame', 'Avatar Frame')}</Label>
                <select
                  id="frame-pref"
                  value={avatarFrame}
                  onChange={(e) => setAvatarFrame(e.target.value as AvatarFrame)}
                  className="border-border bg-surface-2 text-fg h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm"
                >
                  <option value="none">Default Ring</option>
                  {ACHIEVEMENTS.filter((a) => a.unlocksFrame).map((a) => (
                    <option key={a.unlocksFrame} value={a.unlocksFrame}>
                      {a.unlocksFrame} ({a.title})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="locale-pref">{t('settings.language', 'Language')}</Label>
                <select
                  id="locale-pref"
                  value={localePref}
                  onChange={(e) => setLocalePref(e.target.value as LocalePref)}
                  className="border-border bg-surface-2 text-fg h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="border-border/50 space-y-3 border-t pt-4">
            <h3 className="label-mono">Privacy &amp; Notifications</h3>
            <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Join Friends Weekly Leaderboard</p>
                <p className="text-muted text-xs">
                  Opt in to compare weekly focus hours with accepted friends only.
                </p>
              </div>
              <Switch checked={leaderboardOptIn} onCheckedChange={setLeaderboardOptIn} />
            </div>
            <div className="border-border bg-surface-2 flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Show my online activity to friends</p>
                <p className="text-muted text-xs">
                  Lets accepted friends see when you&apos;re online or studying in a room.
                </p>
              </div>
              <Switch checked={showActivity} onCheckedChange={setShowActivity} />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="border-border flex items-center justify-between rounded-lg border p-3 text-xs">
                <span>Room Invites</span>
                <Switch checked={invitesEnabled} onCheckedChange={setInvitesEnabled} />
              </label>
              <label className="border-border flex items-center justify-between rounded-lg border p-3 text-xs">
                <span>Session Reminders</span>
                <Switch checked={remindersEnabled} onCheckedChange={setRemindersEnabled} />
              </label>
              <label className="border-border flex items-center justify-between rounded-lg border p-3 text-xs">
                <span>Friend Requests</span>
                <Switch checked={friendsEnabled} onCheckedChange={setFriendsEnabled} />
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>

        {/* Data Rights */}
        <section className="panel space-y-4 p-6">
          <div className="flex items-center gap-2">
            <ShieldAlert className="text-muted size-4" />
            <h2 className="text-base font-semibold">Your Data &amp; Account</h2>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href="/api/me/export" download>
              <Button variant="outline" size="sm">
                <Download className="mr-2 size-4" /> Export My Data (JSON)
              </Button>
            </a>

            {!confirmDelete ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                className="text-danger hover:text-danger"
              >
                <Trash2 className="mr-2 size-4" /> Delete My Account
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-danger text-xs">Permanent!</span>
                <Button variant="danger" size="sm" onClick={handleDeleteAccount}>
                  Confirm Account Deletion
                </Button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
