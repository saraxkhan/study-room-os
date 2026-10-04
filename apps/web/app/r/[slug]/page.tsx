'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import type { User } from '@supabase/supabase-js';

export default function JoinGate({ params }: { params: Promise<{ slug: string }> }) {
  const router = useRouter();
  const [slug, setSlug] = useState('');
  const [resolving, setResolving] = useState(true);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    params.then((p) => setSlug(p.slug));
  }, [params]);

  useEffect(() => {
    if (!slug) return;
    const check = async () => {
      try {
        const res = await fetch('/api/rooms/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_slug: slug }),
        });
        const data = await res.json();
        if (res.ok) {
          setRoomId(data.id);
        } else {
          toast.error(data.error || 'Invalid link');
          router.push('/');
        }
      } catch {
        toast.error('Network error');
      } finally {
        setResolving(false);
      }
    };
    check();
  }, [slug, router]);

  useEffect(() => {
    const checkAuth = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      setAuthChecked(true);
    };
    checkAuth();
  }, []);

  const handleJoin = async () => {
    if (!roomId) return;
    setLoading(true);
    const supabase = createClient();

    try {
      if (!user) {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) throw error;
      }

      // RPC call to `join_room(slug)` adds us to room_members
      const { error: rpcError } = await supabase.rpc('join_room', { p_slug: slug });
      if (rpcError) throw rpcError;

      router.push(`/room/${roomId}`);
    } catch (err) {
      toast.error((err as Error).message);
      setLoading(false);
    }
  };

  if (resolving || !authChecked) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg">
        <div className="animate-pulse text-muted">Checking link...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-4">
      <div className="panel w-full max-w-sm space-y-8 p-8 text-center animate-[fade-up_0.4s_ease-out]">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">You&apos;ve been invited</h1>
          <p className="text-sm text-muted">Join the study room to collaborate.</p>
        </div>

        <div className="space-y-4">
          <Button variant="primary" className="w-full" size="lg" onClick={handleJoin} disabled={loading}>
            {loading ? 'Joining...' : user ? 'Join Room' : 'Continue as Guest'}
          </Button>

          {!user && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => router.push(`/login?next=/r/${slug}`)}
            >
              Sign in with Email
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
