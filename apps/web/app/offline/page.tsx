'use client';

import Link from 'next/link';
import { BookOpen, RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function OfflinePage() {
  return (
    <main className="bg-bg text-fg flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <div className="panel max-w-md space-y-4 p-8">
        <div className="bg-surface-2 text-warn mx-auto flex size-12 items-center justify-center rounded-full">
          <WifiOff className="size-6" />
        </div>
        <h1 className="text-xl font-bold">You&apos;re offline</h1>
        <p className="text-muted text-sm">
          Live collaboration rooms require a connection, but you can still review already-synced
          flashcards offline — your progress will sync automatically when you reconnect.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link href="/study">
            <Button variant="primary" className="gap-1.5">
              <BookOpen className="size-4" />
              Study Offline Cards
            </Button>
          </Link>
          <Button variant="outline" onClick={() => window.location.reload()} className="gap-1.5">
            <RefreshCw className="size-4" />
            Retry
          </Button>
        </div>
      </div>
    </main>
  );
}
