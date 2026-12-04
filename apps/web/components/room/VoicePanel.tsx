'use client';

import { useEffect, useState } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useIsSpeaking,
  useLocalParticipant,
  useConnectionState,
} from '@livekit/components-react';
import { Mic, MicOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { RoomTimerState } from '@/lib/timer/useRoomTimer';
import { computeCaptureOffset } from '@/lib/timer/compute';
import { Track } from 'livekit-client';
import { createClient } from '@/lib/supabase/client';

export function VoicePanel({ roomId, timerState }: { roomId: string; timerState: RoomTimerState }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [transcriptionEnabled, setTranscriptionEnabled] = useState(true);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const capRes = await fetch('/api/capabilities');
        if (capRes.ok) {
          const caps = (await capRes.json()) as {
            voice?: boolean;
            transcription?: boolean;
          };
          if (active) setTranscriptionEnabled(Boolean(caps.transcription));
          if (!caps.voice) {
            if (active) setError('Voice is not configured');
            return;
          }
        }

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
    void init();
    return () => {
      active = false;
    };
  }, [roomId]);

  if (error) {
    return (
      <div className="text-muted p-4 text-center text-sm">
        Voice unavailable: {error === 'Feature not configured' ? 'LiveKit keys missing' : error}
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
      <VoiceControls timerState={timerState} transcriptionEnabled={transcriptionEnabled} />
    </LiveKitRoom>
  );
}

import { ConsentDialog } from './ConsentDialog';

function VoiceControls({
  timerState,
  transcriptionEnabled,
}: {
  timerState: RoomTimerState;
  transcriptionEnabled: boolean;
}) {
  const { localParticipant } = useLocalParticipant();
  const isSpeaking = useIsSpeaking(localParticipant);
  const state = useConnectionState();

  const [consentOpen, setConsentOpen] = useState(false);
  const [consented, setConsented] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const isFocusing = timerState.timer?.phase === 'focus' && timerState.timer?.status === 'running';
  const sessionId = (timerState.timer as unknown as { session_id?: string })?.session_id;

  const isBreak = timerState.timer?.phase === 'break';
  const micOn = localParticipant.isMicrophoneEnabled;

  const [sessionStart, setSessionStart] = useState<number | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setSessionStart(null);
      return;
    }
    const fetchSessionStart = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('sessions')
        .select('started_at')
        .eq('id', sessionId)
        .single();
      if (data?.started_at) {
        setSessionStart(new Date(data.started_at).getTime());
      }
    };
    void fetchSessionStart();
  }, [sessionId]);

  // AI Transcription capture loop
  useEffect(() => {
    if (!isTranscribing || !sessionId || !isBreak || !micOn) return;
    let active = true;
    let mediaRecorder: MediaRecorder | null = null;
    let interval: ReturnType<typeof setInterval>;

    const trackPub = localParticipant.getTrackPublication(Track.Source.Microphone);
    const mediaStreamTrack = trackPub?.track?.mediaStreamTrack;

    if (!mediaStreamTrack || !sessionStart) return;
    const stream = new MediaStream([mediaStreamTrack]);

    const startRecordingChunk = () => {
      if (!stream || !active) return;

      const thisChunkStart = timerState.serverNow();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/mp4';

      mediaRecorder = new MediaRecorder(stream, { mimeType });

      mediaRecorder.ondataavailable = async (e) => {
        if (e.data.size > 0 && active) {
          const currentOffset = computeCaptureOffset(thisChunkStart, sessionStart);

          const formData = new FormData();
          formData.append('audio', e.data);
          formData.append('offsetSeconds', String(currentOffset));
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

      mediaRecorder.start(); // NO TIMESLICE, self-contained decodable file
    };

    const initCapture = () => {
      if (!active) return;
      startRecordingChunk();

      interval = setInterval(() => {
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop(); // Triggers ondataavailable
        }
        if (active) {
          startRecordingChunk(); // Start next 30s chunk
        }
      }, 30000);
    };

    initCapture();

    return () => {
      active = false;
      clearInterval(interval);
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop(); // The in-flight chunk is discarded intentionally or finalized on unmount/mute
      }
      // Note: We do NOT stop the stream tracks because they are managed by LiveKit
    };
  }, [isTranscribing, sessionId, isBreak, micOn, localParticipant, timerState, sessionStart]);

  // Focus mode force-mute
  useEffect(() => {
    if (isFocusing && localParticipant.isMicrophoneEnabled) {
      void localParticipant.setMicrophoneEnabled(false);
      toast.info('Focus block started. Mic auto-muted.');
    }
  }, [isFocusing, localParticipant]);

  const handleAcceptConsent = () => {
    setConsented(true);
    setConsentOpen(false);
    setIsTranscribing(true);
  };

  const handleDeclineConsent = () => {
    setConsented(false);
    setConsentOpen(false);
    setIsTranscribing(false);
  };

  const handleStartTranscription = () => {
    if (consented) {
      setIsTranscribing(true);
    } else {
      setConsentOpen(true);
    }
  };

  const handleStopTranscription = () => {
    setIsTranscribing(false);
    toast.info('Transcription stopped.');
  };

  const toggleMic = () => {
    if (isFocusing) return;
    void localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled);
  };

  return (
    <>
      <ConsentDialog
        open={consentOpen}
        onAccept={handleAcceptConsent}
        onDecline={handleDeclineConsent}
      />
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-fg text-sm font-medium">Voice Chat</span>
            <div className="flex items-center gap-2">
              <Badge
                tone={state === 'connected' ? 'success' : 'neutral'}
                dot
                pulse={state === 'connected'}
              >
                {state}
              </Badge>
              {isTranscribing && (
                <Badge tone="accent" dot pulse>
                  Transcribing
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isTranscribing ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleStopTranscription}
                className="text-muted hover:text-warn text-xs"
              >
                Stop AI
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleStartTranscription}
                disabled={!sessionId || !transcriptionEnabled}
                title={
                  !transcriptionEnabled
                    ? 'Transcription is not configured on this server'
                    : !sessionId
                      ? 'Start a study session first'
                      : 'Start break-only AI transcription'
                }
                className="text-muted hover:text-accent text-xs"
              >
                Start AI
              </Button>
            )}
            <Button
              variant={isFocusing ? 'outline' : micOn ? 'cyan' : 'ghost'}
              size="icon"
              onClick={toggleMic}
              disabled={isFocusing}
              title={isFocusing ? 'Muted during focus block' : micOn ? 'Mute mic' : 'Unmute mic'}
              className={
                micOn && !isFocusing && isSpeaking ? 'shadow-[var(--shadow-glow-cyan)]' : ''
              }
            >
              {micOn ? <Mic /> : <MicOff />}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
