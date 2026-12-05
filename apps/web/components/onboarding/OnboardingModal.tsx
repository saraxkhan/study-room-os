'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Sparkles, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { useT } from '@/lib/i18n/I18nProvider';

export function OnboardingModal({
  initialOpen,
  initialName,
  initialTimezone,
}: {
  initialOpen: boolean;
  initialName: string;
  initialTimezone: string;
}) {
  const router = useRouter();
  const { t, locale, setLocale } = useT();
  const [open, setOpen] = useState(initialOpen);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(initialName);
  const [timezone, setTimezone] = useState(initialTimezone || 'UTC');
  const [busy, setBusy] = useState(false);

  const markCompleted = async () => {
    await fetch('/api/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: name.trim() || initialName,
        timezone,
        locale,
        onboarding_completed: true,
      }),
    }).catch(() => null);
  };

  const handleSkip = async () => {
    setOpen(false);
    await markCompleted();
    router.refresh();
  };

  const handleOpenDemoRoom = async () => {
    setBusy(true);
    try {
      await markCompleted();
      const res = await fetch('/api/onboarding/sample', { method: 'POST' });
      const json = (await res.json().catch(() => ({}))) as { room?: { id: string } };
      if (!res.ok || !json.room) throw new Error('Failed to create demo room');
      setOpen(false);
      toast.success('Demo room ready with sample flashcards');
      router.push(`/room/${json.room.id}`);
    } catch {
      toast.error('Could not open demo room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) void handleSkip();
        else setOpen(true);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between text-base">
            <span>Step {step} of 3</span>
            <button
              type="button"
              onClick={() => void handleSkip()}
              className="text-muted hover:text-fg text-xs font-normal underline"
            >
              {t('onboarding.skip', 'Skip tour')}
            </button>
          </DialogTitle>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <UserCheck className="text-accent size-4" />
              <h3>{t('onboarding.step1Title', 'Make the study room yours')}</h3>
            </div>
            <div className="space-y-2">
              <Label htmlFor="onb-name">Display Name</Label>
              <Input
                id="onb-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="onb-tz">Timezone</Label>
                <Input id="onb-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="onb-lang">{t('settings.language', 'Language')}</Label>
                <select
                  id="onb-lang"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as 'en' | 'hi')}
                  className="border-border bg-surface-2 text-fg h-10 w-full rounded-[var(--radius-md)] border px-3 text-sm"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="button" variant="primary" onClick={() => setStep(2)}>
                {t('onboarding.next', 'Continue')}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Sparkles className="text-accent size-4" />
              <h3>{t('onboarding.step2Title', 'Start or join a study space')}</h3>
            </div>
            <p className="text-muted text-sm">
              Create your own study room on the dashboard, paste a friend&apos;s invite code, or
              launch a private demo room stocked with starter spaced-repetition flashcards right
              now.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleOpenDemoRoom()}
              >
                {busy ? 'Creating...' : t('onboarding.tryDemo', 'Open Demo Study Room')}
              </Button>
              <Button type="button" variant="primary" onClick={() => setStep(3)}>
                {t('onboarding.next', 'Continue')}
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Clock className="text-accent size-4" />
              <h3>{t('onboarding.step3Title', 'Work in focused Pomodoro blocks')}</h3>
            </div>
            <p className="text-muted text-sm">
              Everyone in a room sees the exact same server-synced timer, shared whiteboard, live
              notes, and optional ambient soundscapes. Earn calm XP and review AI flashcards on your
              own schedule.
            </p>
            <div className="flex justify-end">
              <Button type="button" variant="primary" onClick={() => void handleSkip()}>
                {t('onboarding.finish', 'Go to Dashboard')}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
