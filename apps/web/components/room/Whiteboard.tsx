'use client';

import React, { Component, useState } from 'react';
import { Tldraw } from 'tldraw';
import 'tldraw/tldraw.css';
import { useYDoc } from '@/lib/yjs/useYDoc';
import { useYjsStore } from '@/lib/yjs/useYjsStore';
import { publicEnv } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { CanvasWhiteboard } from './CanvasWhiteboard';
import type { Profile } from '@/lib/supabase/types';

type ErrorBoundaryState = { hasError: boolean; message: string };

class WhiteboardErrorBoundary extends Component<
  { children: React.ReactNode; onFallback: () => void },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-fg text-sm font-medium">
            The interactive whiteboard encountered a rendering issue.
          </p>
          <p className="text-muted max-w-md text-xs">{this.state.message}</p>
          <Button variant="primary" size="sm" onClick={this.props.onFallback}>
            Switch to Simple Canvas
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function Whiteboard({ roomId, profile }: { roomId: string; profile: Profile }) {
  const { doc, provider, status } = useYDoc(roomId, 'board');
  const [forceFallback, setForceFallback] = useState(
    publicEnv.NEXT_PUBLIC_WHITEBOARD === 'fallback',
  );

  const store = useYjsStore({
    doc,
    provider,
    userInfo: { name: profile.display_name, color: profile.color },
  });

  if (forceFallback) {
    return <CanvasWhiteboard doc={doc} status={status} userId={profile.id} color={profile.color} />;
  }

  if (!store || status !== 'connected') {
    return (
      <div className="text-muted flex h-full flex-col items-center justify-center gap-3 text-sm">
        <span>Connecting to whiteboard...</span>
        <Button variant="ghost" size="sm" onClick={() => setForceFallback(true)}>
          Use Simple Canvas
        </Button>
      </div>
    );
  }

  return (
    <WhiteboardErrorBoundary onFallback={() => setForceFallback(true)}>
      <div className="relative h-full w-full">
        <Tldraw
          store={store}
          inferDarkMode
          className="z-0"
          components={{
            StylePanel: () => null,
          }}
        />
      </div>
    </WhiteboardErrorBoundary>
  );
}
