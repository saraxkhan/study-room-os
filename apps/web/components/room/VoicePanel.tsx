'use client';

import { useEffect, useRef, useState } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useIsSpeaking,
  useLocalParticipant,
  useMediaDeviceSelect,
} from '@livekit/components-react';
import { Mic, MicOff, Radio } from 'lucide-react';
import { toast } from 'sonner';
import { Track } from 'livekit-client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip } from '@/components/ui/tooltip';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';
import { computeCaptureOffset } from '@/lib/timer/compute';
import { formatClock } from '@/lib/utils';
import type { Session } from '@/lib/supabase/types';
import { ConsentDialog } from './ConsentDialog';

export function VoicePanel({
  roomId,
  timerState,
  activeSession,
  focusMode,
  silentMode = false,
  voiceCapable,
  transcriptionCapable,
  onMicStateChange,
  onConnectionChange,
}: {
  roomId: string;
  timerState: RoomTimerState;
  activeSession: Session | null;
  focusMode: boolean;
  silentMode?: boolean;
  voiceCapable: boolean;
  transcriptionCapable: boolean;
  onMicStateChange?: (micOn: boolean, speaking: boolean) => void;
  onConnectionChange?: (state: string) => void;
}) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!voiceCapable) {
      setError('Voice is not configured');
      onConnectionChange?.('disabled');
      return;
    }

    let active = true;
    const init = async () => {
      try {
        const res = await fetch('/api/livekit/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to get voice token');
        if (active) setToken(data.token);
      } catch (err) {
        if (active) {
          setError((err as Error).message);
          onConnectionChange?.('error');
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [roomId, voiceCapable, onConnectionChange]);

  // Even when voice is disabled, transcription consent state is respected (zero audio sent without LiveKit mic)
  if (error) {
    return (
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <span className="text-fg text-sm font-medium">Voice Chat</span>
          <Badge tone="neutral">Offline</Badge>
        </div>
        <p className="text-muted text-xs">
          {error === 'Feature not configured' || error === 'Voice is not configured'
            ? 'Voice unavailable (LiveKit keys not configured).'
            : `Voice unavailable: ${error}`}
        </p>
      </div>
    );
  }

  if (!token) {
    return <div className="text-muted p-4 text-center text-sm">Connecting voice...</div>;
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
      <VoiceControls
        timerState={timerState}
        activeSession={activeSession}
        focusMode={focusMode}
        silentMode={silentMode}
        transcriptionCapable={transcriptionCapable}
        onMicStateChange={onMicStateChange}
        onConnectionChange={onConnectionChange}
      />
    </LiveKitRoom>
  );
}

function VoiceControls({
  timerState,
  activeSession,
  focusMode,
  silentMode,
  transcriptionCapable,
  onMicStateChange,
  onConnectionChange,
}: {
  timerState: RoomTimerState;
  activeSession: Session | null;
  focusMode: boolean;
  silentMode: boolean;
  transcriptionCapable: boolean;
  onMicStateChange?: (micOn: boolean, speaking: boolean) => void;
  onConnectionChange?: (state: string) => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const isSpeaking = useIsSpeaking(localParticipant);
  const connState = useConnectionState();
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({
    kind: 'audioinput',
  });

  const [consentOpen, setConsentOpen] = useState(false);
  const [consentedSessionId, setConsentedSessionId] = useState<string | null>(null);
  const [declinedSessionIds, setDeclinedSessionIds] = useState<Record<string, boolean>>({});
  const [isTranscribing, setIsTranscribing] = useState(false);
  const promptedRef = useRef<Record<string, boolean>>({});

  const isFocusing =
    silentMode ||
    (focusMode && timerState.timer?.phase === 'focus' && timerState.timer?.status === 'running');
  const isBreak = timerState.timer?.phase === 'break';
  const micOn = localParticipant.isMicrophoneEnabled;

  useEffect(() => {
    onConnectionChange?.(connState);
  }, [connState, onConnectionChange]);

  useEffect(() => {
    onMicStateChange?.(micOn && !isFocusing, isSpeaking && micOn && !isFocusing);
  }, [micOn, isSpeaking, isFocusing, onMicStateChange]);

  // Prompt every member once when a transcription-enabled session starts or on mid-session join
  useEffect(() => {
    if (!activeSession || !activeSession.transcription_on || !transcriptionCapable) {
      setIsTranscribing(false);
      setConsentOpen(false);
      return;
    }
    const sid = activeSession.id;
    if (!promptedRef.current[sid] && consentedSessionId !== sid && !declinedSessionIds[sid]) {
      promptedRef.current[sid] = true;
      setConsentOpen(true);
    }
  }, [activeSession, transcriptionCapable, consentedSessionId, declinedSessionIds]);

  const sessionId = activeSession?.id ?? null;
  const sessionStart = activeSession ? new Date(activeSession.started_at).getTime() : null;

  // Break-only AI transcription capture loop (30s chunks).
  // Declined users never reach this effect (isTranscribing stays false -> zero audio sent).
  useEffect(() => {
    if (!isTranscribing || !sessionId || !sessionStart || !isBreak || !micOn) return;
    if (consentedSessionId !== sessionId || declinedSessionIds[sessionId]) return;

    const trackPub = localParticipant.getTrackPublication(Track.Source.Microphone);
    const mediaStreamTrack = trackPub?.track?.mediaStreamTrack;
    if (!mediaStreamTrack) return;

    let active = true;
    let mediaRecorder: MediaRecorder | null = null;
    const stream = new MediaStream([mediaStreamTrack]);

    const startRecordingChunk = () => {
      if (!active) return;
      const thisChunkStart = timerState.serverNow();
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/mp4';

      mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorder.ondataavailable = async (e) => {
        if (e.data.size > 0 && active) {
          const offsetSeconds = Math.max(0, computeCaptureOffset(thisChunkStart, sessionStart));
          const formData = new FormData();
          formData.append('audio', e.data);
          formData.append('offsetSeconds', String(offsetSeconds));
          try {
            await fetch(`/api/sessions/${sessionId}/transcribe`, {
              method: 'POST',
              body: formData,
            });
          } catch (err) {
            console.error('Transcription chunk failed', err);
          }
        }
      };
      mediaRecorder.start();
    };

    startRecordingChunk();
    const interval = setInterval(() => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
      if (active) {
        startRecordingChunk();
      }
    }, 30_000);

    return () => {
      active = false;
      clearInterval(interval);
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }
    };
  }, [
    isTranscribing,
    sessionId,
    sessionStart,
    isBreak,
    micOn,
    consentedSessionId,
    declinedSessionIds,
    localParticipant,
    timerState,
  ]);

  // Focus mode force-mute (client-enforced; never auto-unmutes when break begins)
  useEffect(() => {
    if (isFocusing && localParticipant.isMicrophoneEnabled) {
      void localParticipant.setMicrophoneEnabled(false);
      toast.info('Focus block started. Mic auto-muted.');
    }
  }, [isFocusing, localParticipant]);

  const handleAcceptConsent = () => {
    if (sessionId) {
      setConsentedSessionId(sessionId);
      setDeclinedSessionIds((prev) => ({ ...prev, [sessionId]: false }));
      setIsTranscribing(true);
    }
    setConsentOpen(false);
  };

  const handleDeclineConsent = () => {
    if (sessionId) {
      setDeclinedSessionIds((prev) => ({ ...prev, [sessionId]: true }));
    }
    setIsTranscribing(false);
    setConsentOpen(false);
    toast.info('Joined without transcription. Zero audio will be transcribed.');
  };

  const handleStopTranscription = () => {
    if (sessionId) {
      setDeclinedSessionIds((prev) => ({ ...prev, [sessionId]: true }));
    }
    setIsTranscribing(false);
    toast.info('Your transcription has been stopped.');
  };

  const toggleMic = () => {
    if (isFocusing) return;
    void localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled);
  };

  const micTooltip = isFocusing
    ? `Focus block: voice returns in ${formatClock(timerState.remaining)}`
    : micOn
      ? 'Mute microphone'
      : 'Unmute microphone';

  return (
    <>
      <ConsentDialog
        open={consentOpen}
        onAccept={handleAcceptConsent}
        onDecline={handleDeclineConsent}
      />
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <span className="text-fg text-sm font-medium">Voice Chat</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                tone={connState === 'connected' ? 'success' : 'neutral'}
                dot
                pulse={connState === 'connected'}
              >
                {connState}
              </Badge>
              {silentMode && <Badge tone="neutral">Silent co-study</Badge>}
              {isTranscribing && (
                <Badge tone="danger" dot pulse>
                  Transcribing
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isTranscribing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleStopTranscription}
                className="text-danger hover:text-danger text-xs"
              >
                <Radio className="mr-1 size-3" />
                Stop my transcription
              </Button>
            )}
            <Tooltip content={micTooltip} side="top">
              <Button
                variant={isFocusing ? 'outline' : micOn ? 'cyan' : 'ghost'}
                size="icon"
                onClick={toggleMic}
                disabled={isFocusing}
                aria-label={micTooltip}
                className={cn(
                  'min-h-11 min-w-11',
                  micOn && !isFocusing && isSpeaking && 'shadow-[var(--shadow-glow-cyan)]',
                )}
              >
                {micOn ? <Mic /> : <MicOff />}
              </Button>
            </Tooltip>
          </div>
        </div>

        {devices.length > 0 && (
          <label className="flex flex-col gap-1">
            <span className="label-mono">Microphone</span>
            <select
              aria-label="Select microphone input"
              value={activeDeviceId}
              onChange={(e) => void setActiveMediaDevice(e.target.value)}
              className="border-border bg-surface-2 text-fg focus:border-accent h-9 w-full rounded-[var(--radius-md)] border px-2.5 text-xs outline-none"
            >
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Microphone (${d.deviceId.slice(0, 6)})`}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </>
  );
}

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}
