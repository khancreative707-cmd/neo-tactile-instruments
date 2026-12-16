import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";

interface SoundContextValue {
  enabled: boolean;
  toggle: () => void;
  playClick: (intensity?: number) => void;
  playConfirm: () => void;
}

const SoundContext = createContext<SoundContextValue>({
  enabled: false,
  toggle: () => {},
  playClick: () => {},
  playConfirm: () => {},
});

/**
 * Provides Web Audio API synthesized 4ms damped mechanical micro-clicks
 * whenever any tactile control crosses a detent.
 */
export function TactileSoundProvider({
  children,
  defaultEnabled = false,
}: {
  children: React.ReactNode;
  defaultEnabled?: boolean;
}) {
  const [enabled, setEnabled] = useState(defaultEnabled);
  const ctxRef = useRef<AudioContext | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);
  const lastClickTimeRef = useRef(0);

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
      // Pre-generate a short 6ms damped impulse/noise burst buffer
      const sr = ctxRef.current.sampleRate;
      const len = Math.max(1, Math.floor(sr * 0.006));
      const buf = ctxRef.current.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp((-i / len) * 6.5);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      noiseBufferRef.current = buf;
    }
    return ctxRef.current;
  }, []);

  const playClick = useCallback(
    (intensity = 1) => {
      if (!enabled) return;
      const nowMs = performance.now();
      // Subtle rate-limit (~18ms) so ultra-fast flings stay crisp, never muddy
      if (nowMs - lastClickTimeRef.current < 18) return;
      lastClickTimeRef.current = nowMs;

      const ctx = ensureContext();
      if (!ctx || !noiseBufferRef.current) return;

      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBufferRef.current;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(2800, t);
      filter.Q.setValueAtTime(2.4, t);

      const gain = ctx.createGain();
      const peak = Math.min(0.22, Math.max(0.03, 0.12 * intensity));
      gain.gain.setValueAtTime(peak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.0045);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      src.start(t);
      src.stop(t + 0.006);
    },
    [enabled, ensureContext]
  );

  const playConfirm = useCallback(() => {
    if (!enabled) return;
    const ctx = ensureContext();
    if (!ctx || !noiseBufferRef.current) return;

    // Two crisp tightly spaced mechanical ticks for confirmation snap
    [0, 0.045].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const src = ctx.createBufferSource();
      src.buffer = noiseBufferRef.current!;

      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(idx === 0 ? 2200 : 3400, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      src.start(t);
      src.stop(t + 0.007);
    });
  }, [enabled, ensureContext]);

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev;
      if (next) {
        const ctx = ensureContext();
        if (ctx && noiseBufferRef.current) {
          const t = ctx.currentTime;
          const src = ctx.createBufferSource();
          src.buffer = noiseBufferRef.current;
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.setValueAtTime(3000, t);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.11, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.005);
          src.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          src.start(t);
          src.stop(t + 0.006);
        }
      }
      return next;
    });
  }, [ensureContext]);

  return React.createElement(
    SoundContext.Provider,
    { value: { enabled, toggle, playClick, playConfirm } },
    children
  );
}

export function useTactileSound() {
  return useContext(SoundContext);
}
