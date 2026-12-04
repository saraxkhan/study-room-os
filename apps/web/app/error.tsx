'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="bg-bg text-fg flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <p className="label-mono text-danger">Error</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Something went wrong</h1>
      <p className="text-muted mt-2 max-w-md text-sm">
        {error.message || 'An unexpected error occurred while loading this page.'}
      </p>
      <div className="mt-6 flex gap-3">
        <Button variant="primary" onClick={reset}>
          Try Again
        </Button>
        <Link href="/dashboard">
          <Button variant="outline">Back to Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
