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
  applyRubberBand,
  clamp,
  gaussianFactor,
  getLocalCoords,
  invertRubberBand,
  mixTickRgb,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

export interface RotaryDialKnobProps {
  min?: number;
  max?: number;
  defaultValue?: number;
  value?: number;
  onChange?: (value: number) => void;
  unit?: string;
  "aria-label"?: string;
  className?: string;
}

const DIAL_SIZE = 212;
const CENTER = DIAL_SIZE / 2;
const CORE_SIZE = 84;
const NEEDLE_HEIGHT = 14;
const NEEDLE_ORBIT_RADIUS = 49;
const TICK_INNER_RADIUS = 70;
const TICK_BASE_LENGTH = 10;
const TICK_MAX_LENGTH = 26;
const TICK_WIDTH = 4.5;

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;
const ANGLE_SPAN = MAX_ANGLE - MIN_ANGLE;
const TICK_COUNT = 37; // every 7.5° across 270° sweep
const SIGMA_DEG = 26;

/**
 * 02 / ROTARY DIAL
 * Radial ring of capsule ticks around a floating matte-obsidian core.
 * Supports circular angle dragging, vertical drag scrubbing, inertial spin,
 * and circular Gaussian tick elongation.
 */
export function RotaryDialKnob({
  min: rawMin = 0,
  max: rawMax = 99,
  defaultValue = 28,
  value: controlledValue,
  onChange,
  unit = "",
  "aria-label": ariaLabel = "Rotary precision dial",
  className = "",
}: RotaryDialKnobProps) {
  const min = Math.min(rawMin, rawMax);
  const max = Math.max(rawMin, rawMax);
  const span = Math.max(1, max - min);
  const digitCount = Math.max(2, String(Math.abs(max)).length);

  const initialValue = clamp(
    controlledValue !== undefined ? controlledValue : defaultValue,
    min,
    max
  );

  const [display, setDisplay] = useState<{ value: number; direction: 1 | -1 }>({
    value: initialValue,
    direction: 1,
  });
  const [isDragging, setIsDragging] = useState(false);

  const floatValue = useMotionValue(initialValue);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const wheelTimerRef = useRef<number | null>(null);

  const currentValueRef = useRef(initialValue);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    prevAngle: number;
    prevY: number;
    rawVal: number;
    samples: { t: number; v: number }[];
  }>({
    active: false,
    pointerId: -1,
    prevAngle: 0,
    prevY: 0,
    rawVal: initialValue,
    samples: [],
  });

  const valueToAngle = useCallback(
    (val: number) => MIN_ANGLE + ((val - min) / span) * ANGLE_SPAN,
    [min, span]
  );

  const syncVisuals = useCallback(
    (liveVal: number) => {
      const needleAngle = valueToAngle(liveVal);
      if (needleRef.current) {
        needleRef.current.style.transform = `rotate(${needleAngle.toFixed(
          2
        )}deg) translate3d(0, -${NEEDLE_ORBIT_RADIUS}px, 0)`;
      }

      for (let i = 0; i < TICK_COUNT; i++) {
        const el = tickRefs.current[i];
        if (!el) continue;
        const tickAngle = MIN_ANGLE + (i / (TICK_COUNT - 1)) * ANGLE_SPAN;
        const dDeg = Math.abs(tickAngle - needleAngle);
        const factor = gaussianFactor(dDeg, SIGMA_DEG);
        const len =
          TICK_BASE_LENGTH + (TICK_MAX_LENGTH - TICK_BASE_LENGTH) * factor;
        const scaleY = len / TICK_MAX_LENGTH;

        el.style.transform = `rotate(${tickAngle}deg) translate3d(0, -${TICK_INNER_RADIUS}px, 0) scaleY(${scaleY.toFixed(
          4
        )})`;
        el.style.backgroundColor = mixTickRgb(factor * 0.92, "obsidian", tokens);
        el.style.opacity = (0.55 + 0.45 * factor).toFixed(4);
      }
    },
    [tokens, valueToAngle]
  );

  useLayoutEffect(() => {
    syncVisuals(floatValue.get());
  }, [floatValue, syncVisuals]);

  useEffect(() => {
    return floatValue.on("change", (latest) => {
      syncVisuals(latest);
      const snapped = Math.round(clamp(latest, min, max));
      if (snapped !== currentValueRef.current) {
        const direction: 1 | -1 = snapped > currentValueRef.current ? 1 : -1;
        currentValueRef.current = snapped;
        setDisplay({ value: snapped, direction });
        playClickRef.current(0.95);
        onChangeRef.current?.(snapped);
      }
    });
  }, [floatValue, max, min, syncVisuals]);

  const springTo = useCallback(
    (target: number, velocity = 0) => {
      animRef.current?.stop();
      const clamped = Math.round(clamp(target, min, max));
      animRef.current = animate(floatValue, clamped, {
        ...DETENT_SPRING,
        velocity,
      });
    },
    [floatValue, max, min]
  );

  useEffect(() => {
    if (controlledValue === undefined) return;
    const clamped = clamp(controlledValue, min, max);
    if (clamped !== currentValueRef.current && !dragRef.current.active) {
      const prev = currentValueRef.current;
      currentValueRef.current = clamped;
      setDisplay({ value: clamped, direction: clamped > prev ? 1 : -1 });
      springTo(clamped);
    }
  }, [controlledValue, max, min, springTo]);

  useEffect(() => {
    if (!isDragging) return;
    const prev = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = prev;
    };
  }, [isDragging]);

  useEffect(() => {
    return () => {
      animRef.current?.stop();
      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = dialRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (dragRef.current.active) return;
      animRef.current?.stop();
      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);

      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      const px = e.deltaMode === 1 ? delta * 16 : delta;
      const raw = invertRubberBand(floatValue.get(), min, max) + px / 8;
      floatValue.set(applyRubberBand(raw, min, max));

      wheelTimerRef.current = window.setTimeout(() => {
        wheelTimerRef.current = null;
        springTo(Math.round(clamp(floatValue.get(), min, max)));
      }, 110);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [floatValue, max, min, springTo]);

  const pointerAngleFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const local = getLocalCoords(e.currentTarget, e.clientX, e.clientY);
    const dx = local.x - local.width / 2;
    const dy = local.y - local.height / 2;
    // 0° at top (12 o'clock), positive clockwise
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const dist = Math.hypot(dx, dy);
    return { deg, dist, localY: local.y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animRef.current?.stop();
    if (wheelTimerRef.current !== null) {
      window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = null;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const { deg, localY } = pointerAngleFromEvent(e);
    const eff = floatValue.get();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      prevAngle: deg,
      prevY: localY,
      rawVal: invertRubberBand(eff, min, max),
      samples: [{ t: performance.now(), v: eff }],
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const { deg, dist, localY } = pointerAngleFromEvent(e);
    let dVal = 0;

    if (dist > 34) {
      // Circular angle tracking with shortest-path unwrap
      let dAngle = deg - drag.prevAngle;
      if (dAngle > 180) dAngle -= 360;
      if (dAngle < -180) dAngle += 360;
      dVal = (dAngle / ANGLE_SPAN) * span;
    } else {
      // Inner-core vertical scrubbing fallback
      const dy = drag.prevY - localY;
      dVal = (dy / 160) * span;
    }

    drag.prevAngle = deg;
    drag.prevY = localY;
    drag.rawVal += dVal;

    const eff = applyRubberBand(drag.rawVal, min, max);
    floatValue.set(eff);

    const now = performance.now();
    drag.samples.push({ t: now, v: eff });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 100) {
      drag.samples.shift();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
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
        velocity = clamp((last.v - first.v) / dt, -220, 220);
      }
    }

    const cur = floatValue.get();
    if (cur < min || cur > max) {
      springTo(cur < min ? min : max, velocity * 0.35);
      return;
    }

    const projected = clamp(cur + velocity * 0.16, min, max);
    springTo(Math.round(projected), velocity);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else if (e.key === "Home") {
      e.preventDefault();
      springTo(min);
      return;
    } else if (e.key === "End") {
      e.preventDefault();
      springTo(max);
      return;
    } else return;

    e.preventDefault();
    springTo(clamp(currentValueRef.current + delta, min, max));
  };

  const formatted = `${String(display.value).padStart(digitCount, "0")}${unit}`;

  return (
    <div
      ref={dialRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={display.value}
      aria-valuetext={formatted}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
      style={{
        width: DIAL_SIZE,
        height: DIAL_SIZE,
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
      className={[
        "relative flex items-center justify-center rounded-full select-none outline-none",
        `${FOCUS_RING_CLASS} focus-visible:ring-offset-4`,
        isDragging ? "cursor-grabbing" : "cursor-grab",
        className,
      ].join(" ")}
    >
      {/* Radial Capsule Tick Ring */}
      {Array.from({ length: TICK_COUNT }, (_, i) => (
        <div
          key={i}
          ref={(node) => {
            tickRefs.current[i] = node;
          }}
          aria-hidden="true"
          style={{
            position: "absolute",
            left: CENTER,
            top: CENTER - TICK_MAX_LENGTH,
            marginLeft: -TICK_WIDTH / 2,
            width: TICK_WIDTH,
            height: TICK_MAX_LENGTH,
            borderRadius: 9999,
            backgroundColor: COLORS.tick,
            transformOrigin: "50% 100%",
            willChange: "transform, opacity",
          }}
        />
      ))}

      {/* Orbiting Matte-Obsidian Needle */}
      <div
        ref={needleRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: CENTER,
          top: CENTER - NEEDLE_HEIGHT,
          marginLeft: -2.5,
          width: 5,
          height: NEEDLE_HEIGHT,
          borderRadius: 9999,
          backgroundColor: COLORS.obsidian,
          transformOrigin: "50% 100%",
          filter: UNIFIED_SHADOW,
          willChange: "transform",
          zIndex: 15,
        }}
      />

      {/* Central Floating Matte-Black Readout Core */}
      <motion.div
        animate={{ scale: isDragging ? 0.96 : 1 }}
        transition={PRESS_SPRING}
        style={{
          width: CORE_SIZE,
          height: CORE_SIZE,
          backgroundColor: COLORS.obsidian,
          filter: UNIFIED_SHADOW,
        }}
        className="pointer-events-none relative z-20 flex items-center justify-center rounded-full"
      >
        <OdometerValue
          value={formatted}
          direction={display.direction}
          fontSize={20}
          slotHeight={28}
          charWidth="12px"
          className="text-[var(--hardware-ink)]"
        />
      </motion.div>
    </div>
  );
}
