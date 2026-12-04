'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseInviteSlug } from '@/lib/rooms/parseInviteCode';

export function JoinWithCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = parseInviteSlug(code);
    if (!slug) {
      toast.error('Enter a valid invite code or /r/... link');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Room not found or invite expired');
        setLoading(false);
        return;
      }
      router.push(`/room/${data.id}`);
    } catch {
      toast.error('Network error joining room');
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleJoin} className="flex w-full max-w-md items-center gap-2">
      <Input
        aria-label="Join room with invite code or link"
        placeholder="Paste invite code or /r/slug..."
        value={code}
        onChange={(e) => setCode(e.target.value)}
        disabled={loading}
        className="h-10"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={loading || !code.trim()}
        className="shrink-0"
      >
        {loading ? 'Joining...' : 'Join'}
        <ArrowRight className="ml-1 size-4" />
      </Button>
    </form>
  );
}
