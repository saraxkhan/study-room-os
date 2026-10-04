'use client';

import { useEffect, useState } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useIsSpeaking,
  useLocalParticipant,
  useRoomContext,
  useConnectionState,
} from '@livekit/components-react';
import { Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';

export function VoicePanel({ roomId, timerState }: { roomId: string; timerState: RoomTimerState }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const fetchToken = async () => {
      try {
        const res = await fetch('/api/livekit/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to get token');
        if (active) setToken(data.token);
      } catch (err) {
        if (active) setError((err as Error).message);
      }
    };
    void fetchToken();
    return () => {
      active = false;
    };
  }, [roomId]);

  if (error) {
    return (
      <div className="p-4 text-center text-sm text-warn">
        Voice disabled: {error === 'LiveKit is not configured' ? 'API keys missing' : error}
      </div>
    );
  }
  if (!token) {
    return <div className="p-4 text-center text-sm text-muted">Connecting voice...</div>;
  }

  return (
    <LiveKitRoom
      token={token}
      serverUrl={process.env.NEXT_PUBLIC_LIVEKIT_URL}
      connect
      audio={false}
      video={false}
    >
      <RoomAudioRenderer />
      <VoiceControls timerState={timerState} />
    </LiveKitRoom>
  );
}

function VoiceControls({ timerState }: { timerState: RoomTimerState }) {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const isSpeaking = useIsSpeaking(localParticipant);
  const state = useConnectionState();

  const isFocusing =
    timerState.timer?.phase === 'focus' && timerState.timer?.status === 'running';

  // Focus mode force-mute
  useEffect(() => {
    if (isFocusing && localParticipant.isMicrophoneEnabled) {
      void localParticipant.setMicrophoneEnabled(false);
      toast.info('Focus block started. Mic auto-muted.');
    }
  }, [isFocusing, localParticipant]);

  const toggleMic = () => {
    if (isFocusing) return;
    void localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled);
  };

  const micOn = localParticipant.isMicrophoneEnabled;

  return (
    <div className="flex items-center justify-between p-4">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-fg">Voice Chat</span>
        <Badge tone={state === 'connected' ? 'success' : 'neutral'} dot pulse={state === 'connected'}>
          {state}
        </Badge>
      </div>

      <Button
        variant={isFocusing ? 'outline' : micOn ? 'cyan' : 'ghost'}
        size="icon"
        onClick={toggleMic}
        disabled={isFocusing}
        title={isFocusing ? 'Muted during focus block' : micOn ? 'Mute mic' : 'Unmute mic'}
        className={micOn && !isFocusing && isSpeaking ? 'shadow-[var(--shadow-glow-cyan)]' : ''}
      >
        {micOn ? <Mic /> : <MicOff />}
      </Button>
    </div>
  );
}
