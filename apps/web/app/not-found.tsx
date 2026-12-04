import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="bg-bg text-fg flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <p className="label-mono text-accent">404 · Not Found</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">This page doesn&apos;t exist</h1>
      <p className="text-muted mt-2 max-w-md text-sm">
        The study room, report, or invite link may have been deleted or rotated.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/dashboard">
          <Button variant="primary">Go to Dashboard</Button>
        </Link>
        <Link href="/">
          <Button variant="outline">Home</Button>
        </Link>
      </div>
    </div>
  );
}
