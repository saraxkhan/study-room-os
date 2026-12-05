'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, RefreshCw, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { registerCapacitorDeepLinks } from '@/lib/mobile/capacitor';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaManager() {
  const router = useRouter();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const unregisterDeepLinks = registerCapacitorDeepLinks((path) => router.push(path));

    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return unregisterDeepLinks;
    }

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    void navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting) setUpdateWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateWaiting(worker);
            }
          });
        });
      })
      .catch(() => null);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Show subtle iOS Safari "Add to Home Screen" hint if not already standalone
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    const dismissed = sessionStorage.getItem('sro-ios-a2hs-dismissed') === '1';
    if (isIos && !isStandalone && !dismissed) {
      setShowIosGuide(true);
    }

    return () => {
      unregisterDeepLinks();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [router]);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleReloadForUpdate = () => {
    updateWaiting?.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <>
      {updateWaiting && (
        <div
          role="status"
          className="border-accent/40 bg-elevated fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-lg border px-4 py-2.5 text-xs shadow-lg"
        >
          <RefreshCw className="text-accent size-4" />
          <span>New version available</span>
          <Button size="sm" variant="primary" onClick={handleReloadForUpdate}>
            Reload
          </Button>
        </div>
      )}

      {deferredPrompt && (
        <div className="border-border bg-elevated fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border px-4 py-2.5 text-xs shadow-lg">
          <Download className="text-accent size-4" />
          <span>Install Study Room OS app</span>
          <Button size="sm" variant="primary" onClick={() => void handleInstall()}>
            Install
          </Button>
          <button
            type="button"
            aria-label="Dismiss install prompt"
            onClick={() => setDeferredPrompt(null)}
            className="text-muted hover:text-fg"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {showIosGuide && (
        <div className="border-border bg-elevated fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs shadow-lg">
          <div className="flex items-center gap-2">
            <Share className="text-accent size-4 shrink-0" />
            <span>
              Install on iOS: tap <strong>Share</strong> then <strong>Add to Home Screen</strong>.
            </span>
          </div>
          <button
            type="button"
            aria-label="Dismiss iOS install tip"
            onClick={() => {
              sessionStorage.setItem('sro-ios-a2hs-dismissed', '1');
              setShowIosGuide(false);
            }}
            className="text-muted hover:text-fg"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}
