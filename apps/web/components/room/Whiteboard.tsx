'use client';

import React, { Component, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import 'tldraw/tldraw.css';
import { useYDoc, type YDocStatus } from '@/lib/yjs/useYDoc';
import { useYjsStore } from '@/lib/yjs/useYjsStore';
import { publicEnv } from '@/lib/env';
import { Button } from '@/components/ui/button';
import { CanvasWhiteboard, type CanvasElement } from './CanvasWhiteboard';
import type { Profile } from '@/lib/supabase/types';

const Tldraw = dynamic(() => import('tldraw').then((m) => m.Tldraw), {
  ssr: false,
  loading: () => (
    <div className="text-muted flex h-full items-center justify-center text-xs">
      Loading interactive whiteboard...
    </div>
  ),
});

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

const BOARD_EVENT_THROTTLE_MS = 60_000;

export function Whiteboard({
  roomId,
  profile,
  activeSessionId,
  onStatusChange,
  onRegisterLabelsGetter,
}: {
  roomId: string;
  profile: Profile;
  activeSessionId?: string | null;
  onStatusChange?: (status: YDocStatus) => void;
  onRegisterLabelsGetter?: (getter: () => string[]) => void;
}) {
  const { doc, provider, status, coldStarting, wakeSeconds } = useYDoc(roomId, 'board');
  const [forceFallback, setForceFallback] = useState(
    publicEnv.NEXT_PUBLIC_WHITEBOARD === 'fallback',
  );
  const lastEmitRef = useRef<number>(0);
  const activeSessionRef = useRef(activeSessionId);
  activeSessionRef.current = activeSessionId;

  const store = useYjsStore({
    doc,
    provider,
    userInfo: { name: profile.display_name, color: profile.color },
  });

  useEffect(() => {
    onStatusChange?.(status);
  }, [status, onStatusChange]);

  const emitBoardEdited = useRef(() => {
    const now = Date.now();
    if (now - lastEmitRef.current < BOARD_EVENT_THROTTLE_MS) return;
    lastEmitRef.current = now;
    void fetch('/api/activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId,
        type: 'board_edited',
        sessionId: activeSessionRef.current ?? undefined,
      }),
    }).catch(() => {});
  });

  // Debounced activity event on local board edits
  useEffect(() => {
    if (!store) return;
    const unlisten = store.listen(
      () => {
        emitBoardEdited.current();
      },
      { source: 'user', scope: 'document' },
    );
    return unlisten;
  }, [store]);

  useEffect(() => {
    if (!onRegisterLabelsGetter) return;
    onRegisterLabelsGetter(() => {
      if (forceFallback || !store) {
        const els = doc.getArray<CanvasElement>('canvas-elements').toArray();
        return els
          .filter((e): e is Extract<CanvasElement, { kind: 'text' }> => e.kind === 'text')
          .map((e) => e.text)
          .filter(Boolean);
      }
      const labels: string[] = [];
      for (const rec of store.allRecords()) {
        if (rec.typeName === 'shape') {
          const props = rec.props as { text?: unknown } | undefined;
          if (typeof props?.text === 'string' && props.text.trim()) {
            labels.push(props.text.trim());
          }
        }
      }
      return labels;
    });
  }, [doc, store, forceFallback, onRegisterLabelsGetter]);

  if (forceFallback) {
    return <CanvasWhiteboard doc={doc} status={status} userId={profile.id} color={profile.color} />;
  }

  if (!store || status !== 'connected') {
    return (
      <div className="text-muted flex h-full flex-col items-center justify-center gap-3 px-4 text-center text-sm">
        <span>
          {coldStarting
            ? `Waking up the room workspace… (${wakeSeconds}s)`
            : 'Connecting to whiteboard...'}
        </span>
        {coldStarting && (
          <p className="text-muted max-w-xs text-xs">
            Free-tier collaboration servers sleep after inactivity (~30-50s cold start). Retrying
            automatically.
          </p>
        )}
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
