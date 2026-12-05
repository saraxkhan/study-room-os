'use client';

import { useEffect, useRef, useState } from 'react';
import { Headphones, Volume2, VolumeX } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/lib/i18n/I18nProvider';

type SoundMode = 'off' | 'rain' | 'white' | 'brown' | 'lofi';

/**
 * Self-hosted ambient sound synthesizer using browser Web Audio API.
 * Plays strictly locally (never published to LiveKit) and has zero external licensing deps.
 */
export function AmbientSoundPanel({
  silentMode,
  onSilentModeChange,
}: {
  silentMode: boolean;
  onSilentModeChange: (next: boolean) => void;
}) {
  const { t } = useT();
  const [mode, setMode] = useState<SoundMode>('off');
  const [volume, setVolume] = useState(0.25);

  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const stopSourceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const savedVol = localStorage.getItem('sro-ambient-vol');
      if (savedVol) {
        const parsed = Number.parseFloat(savedVol);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) setVolume(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (gainRef.current && ctxRef.current) {
      gainRef.current.gain.setTargetAtTime(volume * 0.35, ctxRef.current.currentTime, 0.05);
    }
    try {
      localStorage.setItem('sro-ambient-vol', String(volume));
    } catch {
      // ignore
    }
  }, [volume]);

  useEffect(() => {
    stopSourceRef.current?.();
    stopSourceRef.current = null;

    if (mode === 'off' || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = ctxRef.current ?? new AudioCtx();
    ctxRef.current = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = volume * 0.35;
    masterGain.connect(ctx.destination);
    gainRef.current = masterGain;

    if (mode === 'lofi') {
      // Calm warm harmonic chord pad (220Hz + 277.18Hz + 329.63Hz)
      const freqs = [220, 277.18, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      filter.connect(masterGain);

      const oscs = freqs.map((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.08;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        return osc;
      });
      stopSourceRef.current = () => {
        for (const o of oscs) {
          try {
            o.stop();
          } catch {
            // ignore
          }
        }
        masterGain.disconnect();
      };
    } else {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (mode === 'brown' || mode === 'rain') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * (mode === 'rain' ? 2.6 : 3.4);
        } else {
          data[i] = white * 0.5;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = mode === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = mode === 'rain' ? 950 : mode === 'brown' ? 380 : 2800;

      source.connect(filter);
      filter.connect(masterGain);
      source.start();

      stopSourceRef.current = () => {
        try {
          source.stop();
        } catch {
          // ignore
        }
        masterGain.disconnect();
      };
    }

    return () => {
      stopSourceRef.current?.();
      stopSourceRef.current = null;
    };
  }, [mode, volume]);

  const modes: Array<{ id: SoundMode; label: string }> = [
    { id: 'off', label: t('ambient.off', 'Off') },
    { id: 'rain', label: t('ambient.rain', 'Rain') },
    { id: 'white', label: t('ambient.white', 'White Noise') },
    { id: 'brown', label: t('ambient.brown', 'Brown Noise') },
    { id: 'lofi', label: t('ambient.lofi', 'Warm Pad') },
  ];

  return (
    <section className="panel space-y-3 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Headphones className="text-accent size-4" />
          <h3 className="label-mono">{t('ambient.title', 'Ambient Sound')}</h3>
        </div>
        {mode !== 'off' ? (
          <Volume2 className="text-accent size-3.5" />
        ) : (
          <VolumeX className="text-muted size-3.5" />
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              mode === m.id
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface-2 text-muted hover:text-fg'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {mode !== 'off' && (
        <div className="space-y-1">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
            aria-label="Ambient sound volume"
            className="accent-accent w-full"
          />
          <p className="text-muted text-[10px]">
            {t('ambient.localOnly', 'Plays locally in your browser only.')}
          </p>
        </div>
      )}

      <div className="border-border/60 flex items-center justify-between gap-2 border-t pt-2.5">
        <div>
          <p className="text-fg text-xs font-medium">
            {t('ambient.silentMode', 'Silent co-study mode')}
          </p>
          <p className="text-muted text-[10.5px]">
            {t('ambient.silentDesc', 'Stay muted cleanly with gentle focus presence')}
          </p>
        </div>
        <Switch
          checked={silentMode}
          onCheckedChange={onSilentModeChange}
          aria-label="Silent co-study mode"
        />
      </div>
    </section>
  );
}
