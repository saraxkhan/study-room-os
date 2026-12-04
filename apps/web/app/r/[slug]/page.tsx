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
  const [validSlug, setValidSlug] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    params.then((p) => setSlug(p.slug));
  }, [params]);

  // Resolve slug to verify it's a real room (resolve_room_slug is granted to anon)
  useEffect(() => {
    if (!slug) return;
    const check = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase.rpc('resolve_room_slug', { p_slug: slug });
        if (error || !data) {
          toast.error('Invalid or expired invite link');
          router.push('/');
        } else {
          setValidSlug(true);
        }
      } catch {
        toast.error('Network error');
      } finally {
        setResolving(false);
      }
    };
    check();
  }, [slug, router]);

  // Check whether the visitor already has a session
  useEffect(() => {
    const checkAuth = async () => {
      const supabase = createClient();
      const {
        data: { user: u },
      } = await supabase.auth.getUser();
      setUser(u);
      setAuthChecked(true);

      // If already signed in and slug is valid, check if already a member
      if (u && slug) {
        try {
          const { data: rid } = await supabase.rpc('resolve_room_slug', { p_slug: slug });
          if (rid) {
            const { data: member } = await supabase
              .from('room_members')
              .select('role')
              .eq('room_id', rid)
              .eq('user_id', u.id)
              .maybeSingle();
            if (member) {
              window.location.assign(`/room/${rid}`);
            }
          }
        } catch {
          // Fall through to manual join button
        }
      }
    };
    checkAuth();
  }, [slug]);

  const handleJoin = async () => {
    if (!validSlug || !slug) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();

      // Step 1: if not signed in, create an anonymous session.
      // signInAnonymously sets auth cookies on document.cookie.
      if (!user) {
        const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) {
          throw new Error(`Sign-in failed: ${anonError.message}`);
        }
        if (!anonData.user) {
          throw new Error('Anonymous sign-in returned no user');
        }
        setUser(anonData.user);
      }

      // Step 2: call the server-side join route.
      // fetch() sends the current document.cookie, so the server sees
      // the anonymous session even though no middleware refresh has run.
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || `Failed to join room (${res.status})`);
      }

      // Step 3: full page navigation so the middleware runs a fresh request
      // with the anonymous session cookie. router.replace / router.push
      // use soft RSC navigation that can silently fail when the server-side
      // session cookies are stale.
      window.location.assign(`/room/${data.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      setErrorMsg(msg);
      toast.error(msg);
      setLoading(false);
    }
  };

  if (resolving || !authChecked) {
    return (
      <div className="bg-bg flex min-h-dvh items-center justify-center">
        <div className="text-muted animate-pulse">Checking link...</div>
      </div>
    );
  }

  return (
    <div className="bg-bg flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="panel w-full max-w-sm animate-[fade-up_0.4s_ease-out] space-y-8 p-8 text-center">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">You&apos;ve been invited</h1>
          <p className="text-muted text-sm">Join the study room to collaborate.</p>
        </div>

        {errorMsg && (
          <p className="text-danger bg-danger-soft rounded-lg px-3 py-2 text-sm">{errorMsg}</p>
        )}

        <div className="space-y-4">
          <Button
            variant="primary"
            className="w-full"
            size="lg"
            onClick={handleJoin}
            disabled={loading}
          >
            {loading ? 'Joining…' : user ? 'Join Room' : 'Continue as Guest'}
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
