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
  PRESS_SPRING,
  UNIFIED_SHADOW,
  applyRubberBand,
  clamp,
  gaussianFactor,
  mixTickRgb,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

const TRACK_WIDTH = 312;
const TICK_COUNT = 25;
const TICK_PITCH = TRACK_WIDTH / (TICK_COUNT - 1); // 13px
const TICK_WIDTH = 4.5;
const TICK_REST_HEIGHT = 24;
const PILL_W = 64;
const PILL_H = 36;
const WAVE_SIGMA = 28;

interface SingleRangeProps {
  min?: number;
  max?: number;
  defaultValue?: number;
  onChange?: (val: number) => void;
  unit?: string;
}

/**
 * 03A / ELASTIC RANGE SLIDER (Single-Thumb)
 * Floating matte-black pill glides over capsule ticks that compress downward
 * and part like a magnetic wave directly beneath the thumb.
 */
export function ElasticRangeSlider({
  min = 0,
  max = 100,
  defaultValue = 42,
  onChange,
  unit = "",
}: SingleRangeProps) {
  const span = Math.max(1, max - min);
  const initial = clamp(defaultValue, min, max);
  const [display, setDisplay] = useState<{ val: number; dir: 1 | -1 }>({
    val: initial,
    dir: 1,
  });
  const [isDragging, setIsDragging] = useState(false);

  const floatVal = useMotionValue(initial);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(initial);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const syncVisuals = useCallback(
    (v: number) => {
      const norm = (v - min) / span;
      const thumbX = norm * TRACK_WIDTH;

      if (thumbRef.current) {
        thumbRef.current.style.transform = `translate3d(${thumbX.toFixed(
          2
        )}px, -50%, 0) translateX(-50%)`;
      }

      for (let i = 0; i < TICK_COUNT; i++) {
        const el = tickRefs.current[i];
        if (!el) continue;
        const tickX = i * TICK_PITCH;
        const dx = tickX - thumbX;
        const d = Math.abs(dx);
        const factor = gaussianFactor(d, WAVE_SIGMA);

        // Compress downward and gently part horizontally beneath the floating pill
        const scaleY = 1 - 0.62 * factor;
        const repelX = d < 0.5 ? 0 : Math.sign(dx) * 3.5 * factor;
        el.style.transform = `translate3d(${repelX.toFixed(
          2
        )}px, 0, 0) scaleY(${scaleY.toFixed(4)})`;
        el.style.backgroundColor = mixTickRgb(factor * 0.55, "mid", tokens);
      }
    },
    [min, span, tokens]
  );

  useLayoutEffect(() => {
    syncVisuals(floatVal.get());
  }, [floatVal, syncVisuals]);

  useEffect(() => {
    return floatVal.on("change", (latest) => {
      syncVisuals(latest);
      const snapped = Math.round(clamp(latest, min, max));
      if (snapped !== curRef.current) {
        const dir: 1 | -1 = snapped > curRef.current ? 1 : -1;
        curRef.current = snapped;
        setDisplay({ val: snapped, dir });
        playClickRef.current(0.8);
        onChangeRef.current?.(snapped);
      }
    });
  }, [floatVal, max, min, syncVisuals]);

  const springTo = useCallback(
    (target: number) => {
      animRef.current?.stop();
      animRef.current = animate(floatVal, clamp(Math.round(target), min, max), DETENT_SPRING);
    },
    [floatVal, max, min]
  );

  const dragPointerId = useRef(-1);

  const valFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return curRef.current;
    const rel = (clientX - rect.left) / rect.width;
    const raw = min + rel * span;
    return applyRubberBand(raw, min, max, 0.25);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animRef.current?.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragPointerId.current = e.pointerId;
    setIsDragging(true);
    floatVal.set(valFromClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerId.current !== e.pointerId) return;
    floatVal.set(valFromClientX(e.clientX));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerId.current !== e.pointerId) return;
    dragPointerId.current = -1;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    springTo(floatVal.get());
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      springTo(curRef.current + step);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      springTo(curRef.current - step);
    }
  };

  const label = `${String(display.val).padStart(2, "0")}${unit}`;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Elastic range slider"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={display.val}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      style={{
        width: TRACK_WIDTH,
        height: 56,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative flex items-center outline-none rounded-full",
        "focus-visible:ring-2 focus-visible:ring-black/15 focus-visible:ring-offset-6",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Capsule Tick Track */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative flex w-full items-center justify-between"
        style={{ height: TICK_REST_HEIGHT }}
      >
        {Array.from({ length: TICK_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              width: TICK_WIDTH,
              height: TICK_REST_HEIGHT,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "center center",
              willChange: "transform",
            }}
          />
        ))}
      </div>

      {/* Floating Matte-Obsidian Pill Thumb */}
      <div
        ref={thumbRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: "50%",
          zIndex: 20,
          filter: UNIFIED_SHADOW,
          willChange: "transform",
        }}
        className="pointer-events-none"
      >
        <motion.div
          animate={{ scale: isDragging ? 0.96 : 1 }}
          transition={PRESS_SPRING}
          style={{
            width: PILL_W,
            height: PILL_H,
            backgroundColor: COLORS.obsidian,
          }}
          className="flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={label}
            direction={display.dir}
            fontSize={15}
            slotHeight={22}
            charWidth="9.5px"
            className="text-[var(--hardware-ink)]"
          />
        </motion.div>
      </div>
    </div>
  );
}

interface DualRangeProps {
  min?: number;
  max?: number;
  minGap?: number;
  defaultRange?: [number, number];
  onChange?: (range: [number, number]) => void;
}

/**
 * 03B / DUAL-INTERVAL SCRUBBER
 * Two independent floating matte-black pill thumbs with live active range
 * highlighting and dual-peak magnetic tick compression.
 */
export function DualIntervalSlider({
  min = 0,
  max = 100,
  minGap = 18,
  defaultRange = [22, 74],
  onChange,
}: DualRangeProps) {
  const span = Math.max(1, max - min);
  const initLo = clamp(defaultRange[0], min, max - minGap);
  const initHi = clamp(defaultRange[1], initLo + minGap, max);

  const [loDisp, setLoDisp] = useState<{ val: number; dir: 1 | -1 }>({
    val: initLo,
    dir: 1,
  });
  const [hiDisp, setHiDisp] = useState<{ val: number; dir: 1 | -1 }>({
    val: initHi,
    dir: 1,
  });
  const [activeThumb, setActiveThumb] = useState<"lo" | "hi" | null>(null);

  const loVal = useMotionValue(initLo);
  const hiVal = useMotionValue(initHi);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const loThumbRef = useRef<HTMLDivElement | null>(null);
  const hiThumbRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animLoRef = useRef<AnimationPlaybackControls | null>(null);
  const animHiRef = useRef<AnimationPlaybackControls | null>(null);

  const loRef = useRef(initLo);
  const hiRef = useRef(initHi);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const syncAll = useCallback(() => {
    const a = loVal.get();
    const b = hiVal.get();
    const xA = ((a - min) / span) * TRACK_WIDTH;
    const xB = ((b - min) / span) * TRACK_WIDTH;

    if (loThumbRef.current) {
      loThumbRef.current.style.transform = `translate3d(${xA.toFixed(
        2
      )}px, -50%, 0) translateX(-50%)`;
    }
    if (hiThumbRef.current) {
      hiThumbRef.current.style.transform = `translate3d(${xB.toFixed(
        2
      )}px, -50%, 0) translateX(-50%)`;
    }

    for (let i = 0; i < TICK_COUNT; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tickX = i * TICK_PITCH;
      const dA = tickX - xA;
      const dB = tickX - xB;
      const fA = gaussianFactor(Math.abs(dA), WAVE_SIGMA);
      const fB = gaussianFactor(Math.abs(dB), WAVE_SIGMA);
      const fMax = Math.max(fA, fB);

      const scaleY = 1 - 0.62 * fMax;
      const repelA = Math.abs(dA) < 0.5 ? 0 : Math.sign(dA) * 3.5 * fA;
      const repelB = Math.abs(dB) < 0.5 ? 0 : Math.sign(dB) * 3.5 * fB;
      const inInterval = tickX >= xA && tickX <= xB;

      el.style.transform = `translate3d(${(repelA + repelB).toFixed(
        2
      )}px, 0, 0) scaleY(${scaleY.toFixed(4)})`;
      el.style.backgroundColor = inInterval
        ? mixTickRgb(0.45 + 0.35 * fMax, "obsidian", tokens)
        : mixTickRgb(fMax * 0.4, "mid", tokens);
    }
  }, [hiVal, loVal, min, span, tokens]);

  useLayoutEffect(() => {
    syncAll();
  }, [syncAll]);

  useEffect(() => {
    const u1 = loVal.on("change", (latest) => {
      syncAll();
      const s = Math.round(clamp(latest, min, max - minGap));
      if (s !== loRef.current) {
        const dir: 1 | -1 = s > loRef.current ? 1 : -1;
        loRef.current = s;
        setLoDisp({ val: s, dir });
        playClickRef.current(0.8);
        onChangeRef.current?.([s, hiRef.current]);
      }
    });
    const u2 = hiVal.on("change", (latest) => {
      syncAll();
      const s = Math.round(clamp(latest, min + minGap, max));
      if (s !== hiRef.current) {
        const dir: 1 | -1 = s > hiRef.current ? 1 : -1;
        hiRef.current = s;
        setHiDisp({ val: s, dir });
        playClickRef.current(0.8);
        onChangeRef.current?.([loRef.current, s]);
      }
    });
    return () => {
      u1();
      u2();
    };
  }, [hiVal, loVal, max, min, minGap, syncAll]);

  const activeRef = useRef<"lo" | "hi" | null>(null);
  const pointerIdRef = useRef(-1);

  const valFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const rel = (clientX - rect.left) / rect.width;
    return min + rel * span;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animLoRef.current?.stop();
    animHiRef.current?.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    const raw = valFromClientX(e.clientX);
    const distLo = Math.abs(raw - loVal.get());
    const distHi = Math.abs(raw - hiVal.get());
    const pick: "lo" | "hi" = distLo <= distHi ? "lo" : "hi";
    activeRef.current = pick;
    setActiveThumb(pick);

    if (pick === "lo") {
      const upper = hiVal.get() - minGap;
      loVal.set(applyRubberBand(Math.min(raw, upper), min, upper, 0.25));
    } else {
      const lower = loVal.get() + minGap;
      hiVal.set(applyRubberBand(Math.max(raw, lower), lower, max, 0.25));
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !activeRef.current) return;
    const raw = valFromClientX(e.clientX);
    if (activeRef.current === "lo") {
      const upper = hiVal.get() - minGap;
      const clampedRaw = raw > upper ? upper : raw;
      loVal.set(applyRubberBand(clampedRaw, min, upper, 0.25));
    } else {
      const lower = loVal.get() + minGap;
      const clampedRaw = raw < lower ? lower : raw;
      hiVal.set(applyRubberBand(clampedRaw, lower, max, 0.25));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const which = activeRef.current;
    pointerIdRef.current = -1;
    activeRef.current = null;
    setActiveThumb(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (which === "lo") {
      const target = Math.round(clamp(loVal.get(), min, hiRef.current - minGap));
      animLoRef.current = animate(loVal, target, DETENT_SPRING);
    } else if (which === "hi") {
      const target = Math.round(clamp(hiVal.get(), loRef.current + minGap, max));
      animHiRef.current = animate(hiVal, target, DETENT_SPRING);
    }
  };

  const onKeyDownThumb = (which: "lo" | "hi") => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else return;
    e.preventDefault();

    if (which === "lo") {
      const target = clamp(loRef.current + delta, min, hiRef.current - minGap);
      animLoRef.current?.stop();
      animLoRef.current = animate(loVal, target, DETENT_SPRING);
    } else {
      const target = clamp(hiRef.current + delta, loRef.current + minGap, max);
      animHiRef.current?.stop();
      animHiRef.current = animate(hiVal, target, DETENT_SPRING);
    }
  };

  return (
    <div
      ref={trackRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        width: TRACK_WIDTH,
        height: 56,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative flex items-center select-none",
        activeThumb ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative flex w-full items-center justify-between"
        style={{ height: TICK_REST_HEIGHT }}
      >
        {Array.from({ length: TICK_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              width: TICK_WIDTH,
              height: TICK_REST_HEIGHT,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "center center",
              willChange: "transform",
            }}
          />
        ))}
      </div>

      {/* Low Thumb */}
      <div
        ref={loThumbRef}
        role="slider"
        tabIndex={0}
        aria-label="Range minimum"
        aria-valuemin={min}
        aria-valuemax={hiDisp.val - minGap}
        aria-valuenow={loDisp.val}
        onKeyDown={onKeyDownThumb("lo")}
        style={{
          position: "absolute",
          left: 0,
          top: "50%",
          zIndex: activeThumb === "lo" ? 25 : 20,
          filter: UNIFIED_SHADOW,
          willChange: "transform",
        }}
        className="outline-none focus-visible:ring-2 focus-visible:ring-black/25 rounded-full"
      >
        <motion.div
          animate={{ scale: activeThumb === "lo" ? 0.96 : 1 }}
          transition={PRESS_SPRING}
          style={{
            width: PILL_W,
            height: PILL_H,
            backgroundColor: COLORS.obsidian,
          }}
          className="flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={String(loDisp.val).padStart(2, "0")}
            direction={loDisp.dir}
            fontSize={15}
            slotHeight={22}
            charWidth="9.5px"
            className="text-[var(--hardware-ink)]"
          />
        </motion.div>
      </div>

      {/* High Thumb */}
      <div
        ref={hiThumbRef}
        role="slider"
        tabIndex={0}
        aria-label="Range maximum"
        aria-valuemin={loDisp.val + minGap}
        aria-valuemax={max}
        aria-valuenow={hiDisp.val}
        onKeyDown={onKeyDownThumb("hi")}
        style={{
          position: "absolute",
          left: 0,
          top: "50%",
          zIndex: activeThumb === "hi" ? 25 : 20,
          filter: UNIFIED_SHADOW,
          willChange: "transform",
        }}
        className="outline-none focus-visible:ring-2 focus-visible:ring-black/25 rounded-full"
      >
        <motion.div
          animate={{ scale: activeThumb === "hi" ? 0.96 : 1 }}
          transition={PRESS_SPRING}
          style={{
            width: PILL_W,
            height: PILL_H,
            backgroundColor: COLORS.obsidian,
          }}
          className="flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={String(hiDisp.val).padStart(2, "0")}
            direction={hiDisp.dir}
            fontSize={15}
            slotHeight={22}
            charWidth="9.5px"
            className="text-[var(--hardware-ink)]"
          />
        </motion.div>
      </div>
    </div>
  );
}
