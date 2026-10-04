'use client';

import { Tldraw } from 'tldraw';
import 'tldraw/tldraw.css';
import { useYDoc } from '@/lib/yjs/useYDoc';
import { useYjsStore } from '@/lib/yjs/useYjsStore';
import type { Profile } from '@/lib/supabase/types';

export function Whiteboard({ roomId, profile }: { roomId: string; profile: Profile }) {
  const { doc, provider, status } = useYDoc(roomId, 'board');
  const store = useYjsStore({
    room: roomId,
    doc,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    provider: provider as any, // tldraw bindings use any for provider
    userInfo: { name: profile.display_name, color: profile.color },
  });

  if (!store || status !== 'connected') {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted">
        Connecting to whiteboard...
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <Tldraw
        store={store}
        inferDarkMode
        className="z-0"
        components={{
          StylePanel: () => null, // Optional: Hide style panel if we want custom UI
        }}
      />
    </div>
  );
}
