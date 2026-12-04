'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';

export default function FriendLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    void params.then((p) => setToken(p.token));
  }, [params]);

  useEffect(() => {
    void (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setSignedIn(Boolean(user));
    })();
  }, []);

  const handleAccept = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('accept_friend_link', { p_token: token });
      if (error) {
        toast.error(error.message || 'Invalid or expired friend link');
        setLoading(false);
        return;
      }
      toast.success('Friend added!');
      router.push('/dashboard');
    } catch {
      toast.error('Network error accepting friend link');
      setLoading(false);
    }
  };

  return (
    <div className="bg-bg flex min-h-dvh items-center justify-center p-4">
      <div className="panel w-full max-w-sm space-y-6 p-8 text-center">
        <div className="bg-accent-soft text-accent mx-auto flex size-12 items-center justify-center rounded-xl">
          <UserPlus className="size-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold">Friend Invite</h1>
          <p className="text-muted text-sm">
            Accept this link to connect and see when you&apos;re both studying.
          </p>
        </div>

        {signedIn === false ? (
          <Button
            variant="primary"
            className="w-full"
            onClick={() => router.push(`/login?next=/f/${token}`)}
          >
            Sign in to Connect
          </Button>
        ) : (
          <Button
            variant="primary"
            className="w-full"
            onClick={handleAccept}
            disabled={loading || signedIn === null}
          >
            {loading ? 'Connecting...' : 'Accept Friend Link'}
          </Button>
        )}
      </div>
    </div>
  );
}
