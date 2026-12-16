import { useCallback, useEffect, useRef, useState } from "react";
import {
  animate,
  type AnimationPlaybackControls,
  type MotionValue,
} from "framer-motion";
import { LIGHT_TOKENS, type ThemeTokens } from "./theme";
import { useTactileLab } from "./lab";

export const COLORS = {
  canvas: "var(--bg-canvas)",
  stage: "var(--bg-stage)",
  well: "var(--bg-well)",
  hairline: "var(--hairline)",
  obsidian: "var(--hardware-bg)",
  hardwareBg: "var(--hardware-bg)",
  hardwareInk: "var(--hardware-ink)",
  tick: "var(--tick-idle)",
  tickActive: "var(--tick-active)",
  tickMid: "var(--ink-muted)",
  inkPrimary: "var(--ink-primary)",
  muted: "var(--ink-muted)",
  white: "var(--hardware-ink)",
  wellHighlight: "var(--well-highlight)",
} as const;

export const UNIFIED_SHADOW = "var(--hardware-shadow)";
export const PRESS_SHADOW = "var(--press-shadow)";

export const DETENT_SPRING = {
  type: "spring" as const,
  stiffness: 340,
  damping: 32,
  mass: 0.8,
};

export const DIGIT_SPRING = {
  type: "spring" as const,
  stiffness: 500,
  damping: 32,
  mass: 0.6,
};

export const PRESS_SPRING = {
  type: "spring" as const,
  stiffness: 600,
  damping: 35,
  mass: 0.5,
};

export const RUBBER_BAND_FACTOR = 0.25;

export const FOCUS_RING_CLASS =
  "focus-visible:ring-2 focus-visible:ring-[var(--hardware-bg)]/30";

export const FONT_STACK =
  '"Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

export function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Returns normalized local coordinates inside an element, compensating for any
 * CSS transform scale (e.g., FocusStageModal's scale(1.16)).
 */
export function getLocalCoords(
  el: HTMLElement,
  clientX: number,
  clientY: number
): { x: number; y: number; width: number; height: number } {
  const rect = el.getBoundingClientRect();
  const w = el.offsetWidth || rect.width || 1;
  const h = el.offsetHeight || rect.height || 1;
  const scaleX = rect.width / w || 1;
  const scaleY = rect.height / h || 1;
  return {
    x: (clientX - rect.left) / scaleX,
    y: (clientY - rect.top) / scaleY,
    width: w,
    height: h,
  };
}

/**
 * Gaussian proximity falloff factor in [0, 1].
 */
export function gaussianFactor(distance: number, sigma: number): number {
  return Math.exp(-(distance * distance) / (2 * sigma * sigma));
}

/**
 * Smoothly blends idle tick RGB toward active or mid ink RGB using live ThemeTokens.
 */
export function mixTickRgb(
  t: number,
  target: "mid" | "obsidian" = "obsidian",
  tokens: ThemeTokens = LIGHT_TOKENS
): string {
  const k = clamp(t, 0, 1);
  const start = tokens.tickIdleRgb;
  const end = target === "mid" ? tokens.tickMidRgb : tokens.tickActiveRgb;
  const r = Math.round(lerp(start[0], end[0], k));
  const g = Math.round(lerp(start[1], end[1], k));
  const b = Math.round(lerp(start[2], end[2], k));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Reversible elastic rubber-band resistance outside [lo, hi].
 */
export function applyRubberBand(
  raw: number,
  lo: number,
  hi: number,
  factor = RUBBER_BAND_FACTOR
): number {
  if (raw < lo) return lo + (raw - lo) * factor;
  if (raw > hi) return hi + (raw - hi) * factor;
  return raw;
}

export function invertRubberBand(
  effective: number,
  lo: number,
  hi: number,
  factor = RUBBER_BAND_FACTOR
): number {
  if (effective < lo) return lo + (effective - lo) / factor;
  if (effective > hi) return hi + (effective - hi) / factor;
  return effective;
}

export function useRubberBand(lo: number, hi: number, factor = RUBBER_BAND_FACTOR) {
  const forward = useCallback(
    (raw: number) => applyRubberBand(raw, lo, hi, factor),
    [lo, hi, factor]
  );
  const inverse = useCallback(
    (eff: number) => invertRubberBand(eff, lo, hi, factor),
    [lo, hi, factor]
  );
  return { apply: forward, invert: inverse };
}

interface VelocitySample {
  t: number;
  v: number;
}

export interface UseInertialDragOptions {
  motionValue: MotionValue<number>;
  min: number;
  max: number;
  pixelsPerUnit: number;
  axis?: "x" | "y";
  invertDirection?: boolean;
  decaySeconds?: number;
  snapStep?: number;
  onSnapEnd?: (target: number) => void;
}

/**
 * Shared 1:1 PointerEvents drag + velocity sampling + elastic rubber-band +
 * scale-safe coordinate handling + critically-damped inertial detent snap hook.
 */
export function useInertialDrag({
  motionValue,
  min,
  max,
  pixelsPerUnit,
  axis = "x",
  invertDirection = true,
  decaySeconds = 0.2,
  snapStep = 1,
  onSnapEnd,
}: UseInertialDragOptions) {
  const [isDragging, setIsDragging] = useState(false);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const { patchEnabled, spring, reportVelocity } = useTactileLab();

  const activeSpring = patchEnabled
    ? { type: "spring" as const, ...spring }
    : DETENT_SPRING;

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startCoord: number;
    rawStart: number;
    scale: number;
    samples: VelocitySample[];
  }>({
    active: false,
    pointerId: -1,
    startCoord: 0,
    rawStart: min,
    scale: 1,
    samples: [],
  });

  const stopAnimation = useCallback(() => {
    animRef.current?.stop();
    animRef.current = null;
  }, []);

  const springTo = useCallback(
    (target: number, velocity = 0) => {
      stopAnimation();
      const clamped = clamp(target, min, max);
      animRef.current = animate(motionValue, clamped, {
        ...activeSpring,
        velocity,
        onComplete: () => {
          reportVelocity(0);
          onSnapEnd?.(clamped);
        },
      });
    },
    [activeSpring, max, min, motionValue, onSnapEnd, reportVelocity, stopAnimation]
  );

  useEffect(() => {
    if (!isDragging) return;
    const prev = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = prev;
    };
  }, [isDragging]);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stopAnimation();
      e.currentTarget.setPointerCapture(e.pointerId);

      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const scale =
        axis === "x"
          ? el.offsetWidth > 0
            ? rect.width / el.offsetWidth
            : 1
          : el.offsetHeight > 0
          ? rect.height / el.offsetHeight
          : 1;

      const coord = axis === "x" ? e.clientX : e.clientY;
      const eff = motionValue.get();
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startCoord: coord,
        rawStart: invertRubberBand(eff, min, max),
        scale: scale || 1,
        samples: [{ t: performance.now(), v: eff }],
      };
      setIsDragging(true);
    },
    [axis, max, min, motionValue, stopAnimation]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      const coord = axis === "x" ? e.clientX : e.clientY;
      const delta = (coord - drag.startCoord) / drag.scale;
      const signedDelta = invertDirection ? -delta : delta;
      const raw = drag.rawStart + signedDelta / pixelsPerUnit;
      const eff = applyRubberBand(raw, min, max);
      motionValue.set(eff);

      const now = performance.now();
      drag.samples.push({ t: now, v: eff });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 100) {
        drag.samples.shift();
      }
      if (drag.samples.length >= 2) {
        const first = drag.samples[0];
        const dt = (now - first.t) / 1000;
        if (dt > 0.004) reportVelocity((eff - first.v) / dt);
      }
    },
    [axis, invertDirection, max, min, motionValue, pixelsPerUnit, reportVelocity]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      drag.active = false;
      drag.pointerId = -1;
      setIsDragging(false);

      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const now = performance.now();
      const samples = drag.samples;
      const last = samples[samples.length - 1];
      let velocity = 0;

      if (last && now - last.t <= 80 && samples.length >= 2) {
        const first = samples[0];
        const dt = (last.t - first.t) / 1000;
        if (dt > 0.004) {
          velocity = clamp((last.v - first.v) / dt, -140, 140);
        }
      }

      reportVelocity(velocity);

      const current = motionValue.get();
      if (current < min || current > max) {
        springTo(current < min ? min : max, velocity * 0.35);
        return;
      }

      const projected = clamp(current + velocity * decaySeconds, min, max);
      const snapped = Math.round(projected / snapStep) * snapStep;
      springTo(snapped, velocity);
    },
    [decaySeconds, max, min, motionValue, reportVelocity, snapStep, springTo]
  );

  return {
    isDragging,
    springTo,
    stopAnimation,
    dragRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
