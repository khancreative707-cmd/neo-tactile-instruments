import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  animate,
  motion,
  useMotionValue,
  type AnimationPlaybackControls,
} from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  DETENT_SPRING,
  FOCUS_RING_CLASS,
  PRESS_SPRING,
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";

// Deterministic organic waveform amplitudes in [0.22, 0.96]
const WAVE_AMPLITUDES = [
  0.26, 0.42, 0.64, 0.48, 0.82, 0.94, 0.71, 0.39, 0.56, 0.88, 0.74, 0.52,
  0.34, 0.68, 0.91, 0.84, 0.61, 0.43, 0.77, 0.96, 0.69, 0.45, 0.31, 0.58,
  0.85, 0.72, 0.49, 0.63, 0.88, 0.54, 0.36, 0.47, 0.62, 0.38, 0.25,
];

const BAR_COUNT = WAVE_AMPLITUDES.length;
const BAR_WIDTH = 4.5;
const BAR_GAP = 4.5;
const BAR_PITCH = BAR_WIDTH + BAR_GAP; // 9px
const TRACK_WIDTH = (BAR_COUNT - 1) * BAR_PITCH + BAR_WIDTH; // 310.5px
const MAX_BAR_HEIGHT = 44;
const PILL_W = 68;
const PILL_H = 34;
const TRACK_TOP = PILL_H + 14;
const TOTAL_HEIGHT = TRACK_TOP + MAX_BAR_HEIGHT + 14;
const TOTAL_SECONDS = 90; // 01:30

function formatTime(secs: number, maxSecs = TOTAL_SECONDS): string {
  const s = clamp(Math.round(secs), 0, maxSecs);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export interface WaveTimelineScrubberProps {
  durationSeconds?: number;
  defaultTime?: number;
  onChange?: (seconds: number) => void;
}

/**
 * 10 / WAVE TIMELINE SCRUBBER
 * Bottom-aligned 4.5px rounded waveform bars with a scrubbing matte-black needle
 * topped by a rolling MM:SS odometer pill. Bars swell locally under the needle
 * and played bars tint matte obsidian (#0A0A0A).
 */
export function WaveTimelineScrubber({
  durationSeconds = TOTAL_SECONDS,
  defaultTime = 34,
  onChange,
}: WaveTimelineScrubberProps) {
  const initial = clamp(defaultTime, 0, durationSeconds);
  const [displaySec, setDisplaySec] = useState(initial);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const floatSec = useMotionValue(initial);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curSecRef = useRef(initial);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const syncVisuals = useCallback(
    (sec: number) => {
      const norm = clamp(sec / durationSeconds, 0, 1);
      const headX = norm * TRACK_WIDTH;

      if (headRef.current) {
        headRef.current.style.transform = `translate3d(${headX.toFixed(
          2
        )}px, 0, 0) translateX(-50%)`;
      }

      for (let i = 0; i < BAR_COUNT; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const barCenterX = i * BAR_PITCH + BAR_WIDTH / 2;
        const d = Math.abs(barCenterX - headX);
        const swell = gaussianFactor(d, 22);
        const baseAmp = WAVE_AMPLITUDES[i];
        const boostedAmp = clamp(baseAmp + 0.28 * swell, 0.18, 1);

        el.style.transform = `scaleY(${boostedAmp.toFixed(4)})`;
        el.style.backgroundColor =
          barCenterX <= headX + 1.5 ? COLORS.obsidian : COLORS.tick;
      }
    },
    [durationSeconds]
  );

  useLayoutEffect(() => {
    syncVisuals(floatSec.get());
  }, [floatSec, syncVisuals]);

  useEffect(() => {
    return floatSec.on("change", (latest) => {
      syncVisuals(latest);
      const rounded = Math.round(clamp(latest, 0, durationSeconds));
      if (rounded !== curSecRef.current) {
        curSecRef.current = rounded;
        setDisplaySec(rounded);
        if (!isPlayingRef.current) playClickRef.current(0.65);
        onChangeRef.current?.(rounded);
      }
    });
  }, [durationSeconds, floatSec, syncVisuals]);

  // Smooth playback loop when playing
  useEffect(() => {
    if (!isPlaying) return;
    let lastTs = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const next = floatSec.get() + dt;
      if (next >= durationSeconds) {
        floatSec.set(0);
      } else {
        floatSec.set(next);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [durationSeconds, floatSec, isPlaying]);

  const pointerIdRef = useRef(-1);

  const secFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return curSecRef.current;
    const rel = clamp((clientX - rect.left) / rect.width, 0, 1);
    return rel * durationSeconds;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animRef.current?.stop();
    setIsPlaying(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    setIsDragging(true);
    floatSec.set(secFromClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    floatSec.set(secFromClientX(e.clientX));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = -1;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    animRef.current = animate(
      floatSec,
      Math.round(clamp(floatSec.get(), 0, durationSeconds)),
      DETENT_SPRING
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      animRef.current?.stop();
      animRef.current = animate(
        floatSec,
        clamp(curSecRef.current + step, 0, durationSeconds),
        DETENT_SPRING
      );
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      animRef.current?.stop();
      animRef.current = animate(
        floatSec,
        clamp(curSecRef.current - step, 0, durationSeconds),
        DETENT_SPRING
      );
    } else if (e.key === " ") {
      e.preventDefault();
      setIsPlaying((p) => !p);
    }
  };

  return (
    <div className="flex items-end gap-4 select-none">
      {/* Compact Play / Pause Capsule */}
      <motion.button
        type="button"
        aria-label={isPlaying ? "Pause timeline" : "Play timeline"}
        onClick={() => setIsPlaying((p) => !p)}
        whileTap={{ scale: 0.94 }}
        transition={PRESS_SPRING}
        style={{
          width: 40,
          height: 40,
          backgroundColor: isPlaying ? COLORS.obsidian : COLORS.well,
          color: isPlaying ? COLORS.white : COLORS.inkPrimary,
          boxShadow: isPlaying ? "none" : COLORS.wellHighlight,
          filter: isPlaying ? UNIFIED_SHADOW : "none",
        }}
        className={`mb-3 flex shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 outline-none ${FOCUS_RING_CLASS}`}
      >
        {isPlaying ? (
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="currentColor"
          >
            <rect x="3" y="2.5" width="2.8" height="9" rx="1.4" />
            <rect x="8.2" y="2.5" width="2.8" height="9" rx="1.4" />
          </svg>
        ) : (
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="currentColor"
            className="ml-0.5"
          >
            <path d="M3.5 2.6a.9.9 0 0 1 1.35-.78l6.8 4.4a.9.9 0 0 1 0 1.56l-6.8 4.4a.9.9 0 0 1-1.35-.78V2.6Z" />
          </svg>
        )}
      </motion.button>

      {/* Scrubbable Waveform Track */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Wave timeline scrubber"
        aria-valuemin={0}
        aria-valuemax={durationSeconds}
        aria-valuenow={displaySec}
        aria-valuetext={formatTime(displaySec, durationSeconds)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        style={{
          width: TRACK_WIDTH,
          height: TOTAL_HEIGHT,
          touchAction: "none",
          userSelect: "none",
        }}
        className={[
          "relative outline-none rounded-2xl",
          `${FOCUS_RING_CLASS} focus-visible:ring-offset-4`,
          isDragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        {/* Bottom-Aligned Waveform Bars */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 flex items-end"
          style={{
            top: TRACK_TOP,
            height: MAX_BAR_HEIGHT,
            gap: BAR_GAP,
          }}
        >
          {WAVE_AMPLITUDES.map((_, i) => (
            <div
              key={i}
              ref={(node) => {
                barRefs.current[i] = node;
              }}
              style={{
                width: BAR_WIDTH,
                height: MAX_BAR_HEIGHT,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                transformOrigin: "bottom center",
                willChange: "transform",
              }}
            />
          ))}
        </div>

        {/* Matte-Black Needle + Compact MM:SS Odometer Pill */}
        <div
          ref={headRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-center"
          style={{
            filter: UNIFIED_SHADOW,
            willChange: "transform",
          }}
        >
          <div
            className="flex items-center justify-center rounded-full"
            style={{
              width: PILL_W,
              height: PILL_H,
              backgroundColor: COLORS.obsidian,
            }}
          >
            <OdometerValue
              value={formatTime(displaySec, durationSeconds)}
              fontSize={13}
              slotHeight={18}
              charWidth="8.2px"
              className="text-[var(--hardware-ink)]"
            />
          </div>
          <div
            className="rounded-full"
            style={{
              width: 5,
              height: MAX_BAR_HEIGHT + 28,
              marginTop: -2,
              backgroundColor: COLORS.obsidian,
            }}
          />
        </div>
      </div>
    </div>
  );
}
