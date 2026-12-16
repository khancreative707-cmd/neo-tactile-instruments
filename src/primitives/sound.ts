import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

export type SoundVoice = "ceramic" | "brass" | "thock";

export const SOUND_VOICES: SoundVoice[] = ["ceramic", "brass", "thock"];

interface SoundContextValue {
  enabled: boolean;
  voice: SoundVoice;
  impulseSeq: number;
  toggle: () => void;
  setVoice: (v: SoundVoice) => void;
  cycleVoice: () => void;
  playClick: (intensity?: number) => void;
  playConfirm: () => void;
}

const SoundContext = createContext<SoundContextValue>({
  enabled: false,
  voice: "ceramic",
  impulseSeq: 0,
  toggle: () => {},
  setVoice: () => {},
  cycleVoice: () => {},
  playClick: () => {},
  playConfirm: () => {},
});

const VOICE_PARAMS: Record<
  SoundVoice,
  { freq: number; q: number; decay: number; type: BiquadFilterType; gain: number }
> = {
  ceramic: { freq: 2800, q: 2.4, decay: 0.0045, type: "bandpass", gain: 0.12 },
  brass: { freq: 4300, q: 4.0, decay: 0.0055, type: "bandpass", gain: 0.11 },
  thock: { freq: 920, q: 1.3, decay: 0.0075, type: "lowpass", gain: 0.16 },
};

/**
 * Provides Web Audio API synthesized mechanical micro-clicks with selectable voices
 * (Ceramic, Brass, Thock) and live impulse sequence notifications.
 */
export function TactileSoundProvider({
  children,
  defaultEnabled = false,
}: {
  children: React.ReactNode;
  defaultEnabled?: boolean;
}) {
  const [enabled, setEnabled] = useState(defaultEnabled);
  const [voice, setVoice] = useState<SoundVoice>("ceramic");
  const [impulseSeq, setImpulseSeq] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const lastClickTimeRef = useRef(0);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  const ensureContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!ctxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current.state === "suspended") {
      void ctxRef.current.resume();
    }
    if (!noiseBufferRef.current && ctxRef.current) {
      const sr = ctxRef.current.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.008));
      const buf = ctxRef.current.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp((-i / len) * 6.0);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      noiseBufferRef.current = buf;
    }
    return ctxRef.current;
  }, []);

  const triggerBurst = useCallback(
    (v: SoundVoice, intensity = 1, offsetSec = 0) => {
      const ctx = ensureContext();
      if (!ctx || !noiseBufferRef.current) return;

      const cfg = VOICE_PARAMS[v];
      const t = ctx.currentTime + offsetSec;
      const src = ctx.createBufferSource();
      src.buffer = noiseBufferRef.current;

      const filter = ctx.createBiquadFilter();
      filter.type = cfg.type;
      filter.frequency.setValueAtTime(cfg.freq, t);
      filter.Q.setValueAtTime(cfg.q, t);

      const gain = ctx.createGain();
      const peak = Math.min(0.24, Math.max(0.03, cfg.gain * intensity));
      gain.gain.setValueAtTime(peak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + cfg.decay);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      src.start(t);
      src.stop(t + 0.008);
    },
    [ensureContext]
  );

  const playClick = useCallback(
    (intensity = 1) => {
      if (!enabled) return;
      const nowMs = performance.now();
      if (nowMs - lastClickTimeRef.current < 18) return;
      lastClickTimeRef.current = nowMs;
      triggerBurst(voiceRef.current, intensity);
      setImpulseSeq((s) => (s + 1) % 10000);
    },
    [enabled, triggerBurst]
  );

  const playConfirm = useCallback(() => {
    if (!enabled) return;
    triggerBurst(voiceRef.current, 1.15, 0);
    triggerBurst(voiceRef.current, 1.35, 0.045);
    setImpulseSeq((s) => (s + 1) % 10000);
  }, [enabled, triggerBurst]);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      if (next) {
        triggerBurst(voiceRef.current, 1);
      }
      return next;
    });
  }, [triggerBurst]);

  const cycleVoice = useCallback(() => {
    setVoice((prev) => {
      const next =
        SOUND_VOICES[(SOUND_VOICES.indexOf(prev) + 1) % SOUND_VOICES.length];
      voiceRef.current = next;
      if (enabled) triggerBurst(next, 1.1);
      return next;
    });
  }, [enabled, triggerBurst]);

  return React.createElement(
    SoundContext.Provider,
    {
      value: {
        enabled,
        voice,
        impulseSeq,
        toggle,
        setVoice,
        cycleVoice,
        playClick,
        playConfirm,
      },
    },
    children
  );
}

export function useTactileSound() {
  return useContext(SoundContext);
}
