'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { toast } from 'sonner';

import { Suspense } from 'react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next') || '/dashboard';

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    // If already logged in (not anon), redirect
    const checkUser = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user && !user.is_anonymous) {
          router.push(next);
        }
      } catch (err) {
        console.warn('Supabase auth check failed (service may be unreachable):', err);
      }
    };
    void checkUser();
  }, [router, next]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });

      if (error) {
        toast.error(error.message);
      } else {
        setSent(true);
        toast.success('Magic link sent to ' + email);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to connect to auth service');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel p-6">
      {sent ? (
        <div className="space-y-4 py-4 text-center">
          <div className="text-xl">✉️</div>
          <p className="text-fg text-sm">
            We sent a magic link to <strong className="text-accent">{email}</strong>.
          </p>
          <p className="text-muted text-xs">Click the link in the email to sign in.</p>
        </div>
      ) : (
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <Button type="submit" variant="primary" className="w-full" disabled={loading || !email}>
            {loading ? 'Sending link...' : 'Send Magic Link'}
          </Button>
        </form>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="bg-bg flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm animate-[fade-up_0.4s_ease-out] space-y-8">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-bold tracking-tight">Welcome back</h1>
          <p className="text-muted text-sm">Sign in to your account</p>
        </div>

        <Suspense fallback={<div className="panel p-6 text-center">Loading...</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
