import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useMotionValue } from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  FOCUS_RING_CLASS,
  FONT_STACK,
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
  useInertialDrag,
  useRubberBand,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useTactileLab } from "../primitives/lab";

export interface LinearRulerPickerProps {
  min?: number;
  max?: number;
  defaultValue?: number;
  value?: number;
  onChange?: (value: number) => void;
  "aria-label"?: string;
  className?: string;
}

const TICK_WIDTH = 4.5;
const TICK_PITCH = 13;
const MIN_TICK_HEIGHT = 12;
const MAX_TICK_HEIGHT = 50;
const SIGMA = 78;
const FADE_RADIUS = 155;
const FADE_POWER = 1.6;
const VIRTUAL_RADIUS = 16;
const SLOT_COUNT = VIRTUAL_RADIUS * 2 + 1;

const PILL_WIDTH = 76;
const PILL_HEIGHT = 44;
const STEM_WIDTH = 5;
const STEM_GAP_ABOVE_TICKS = 20;
const STEM_PROTRUSION_BELOW = 24;
const STEM_OVERLAP_INTO_PILL = 2;
const STEM_HEIGHT =
  STEM_OVERLAP_INTO_PILL +
  STEM_GAP_ABOVE_TICKS +
  MAX_TICK_HEIGHT +
  STEM_PROTRUSION_BELOW;
const TRACK_TOP = PILL_HEIGHT + STEM_GAP_ABOVE_TICKS;
const TOTAL_VISUAL_HEIGHT = TRACK_TOP + MAX_TICK_HEIGHT + STEM_PROTRUSION_BELOW;
const WHEEL_SNAP_DEBOUNCE_MS = 110;

function formatPadded(val: number, minDigits: number): string {
  const sign = val < 0 ? "-" : "";
  return sign + String(Math.abs(val)).padStart(minDigits, "0");
}

/**
 * 01 / LINEAR RULER
 * Tactile scrubbing ruler with fixed center lollipop playhead,
 * 120fps Gaussian bell-curve ticks, and rolling odometer readout.
 */
export function LinearRulerPicker({
  min: rawMin = 1,
  max: rawMax = 50,
  defaultValue = 1,
  value: controlledValue,
  onChange,
  "aria-label": ariaLabel = "Linear ruler picker",
  className = "",
}: LinearRulerPickerProps) {
  const min = Math.min(rawMin, rawMax);
  const max = Math.max(rawMin, rawMax);
  const maxIndex = max - min;
  const digitCount = Math.max(
    2,
    String(Math.max(Math.abs(min), Math.abs(max))).length
  );

  const initialValue = clamp(
    controlledValue !== undefined ? controlledValue : defaultValue,
    min,
    max
  );
  const initialIndex = initialValue - min;

  const [display, setDisplay] = useState<{ value: number; direction: 1 | -1 }>({
    value: initialValue,
    direction: 1,
  });

  const floatIndex = useMotionValue(initialIndex);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const wheelSnapTimerRef = useRef<number | null>(null);
  const currentValueRef = useRef(initialValue);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { curveOverlay } = useTactileLab();

  const rubber = useRubberBand(0, maxIndex);
  const { isDragging, springTo, stopAnimation, dragRef, handlers } =
    useInertialDrag({
      motionValue: floatIndex,
      min: 0,
      max: maxIndex,
      pixelsPerUnit: TICK_PITCH,
      axis: "x",
      invertDirection: true,
    });

  const syncTicks = useCallback(
    (liveIndex: number) => {
      const centerIdx = Math.round(liveIndex);
      for (let slot = -VIRTUAL_RADIUS; slot <= VIRTUAL_RADIUS; slot++) {
        const el = tickRefs.current[slot + VIRTUAL_RADIUS];
        if (!el) continue;

        const tickIdx = centerIdx + slot;
        if (tickIdx < 0 || tickIdx > maxIndex) {
          el.style.opacity = "0";
          el.style.transform = `translate3d(0px, 0, 0) scaleY(${(
            MIN_TICK_HEIGHT / MAX_TICK_HEIGHT
          ).toFixed(4)})`;
          continue;
        }

        const offsetX = (tickIdx - liveIndex) * TICK_PITCH;
        const d = Math.abs(offsetX);
        const factor = gaussianFactor(d, SIGMA);
        const height =
          MIN_TICK_HEIGHT + (MAX_TICK_HEIGHT - MIN_TICK_HEIGHT) * factor;
        const scaleY = height / MAX_TICK_HEIGHT;
        const opacity =
          d >= FADE_RADIUS
            ? 0
            : Math.max(0, 1 - Math.pow(d / FADE_RADIUS, FADE_POWER));

        el.style.transform = `translate3d(${offsetX.toFixed(
          3
        )}px, 0, 0) scaleY(${scaleY.toFixed(4)})`;
        el.style.opacity = opacity.toFixed(4);
      }
    },
    [maxIndex]
  );

  useLayoutEffect(() => {
    syncTicks(floatIndex.get());
  }, [floatIndex, syncTicks]);

  useEffect(() => {
    return floatIndex.on("change", (latest) => {
      syncTicks(latest);
      const snapped = Math.round(clamp(latest, 0, maxIndex));
      const nextValue = min + snapped;
      if (nextValue !== currentValueRef.current) {
        const direction: 1 | -1 = nextValue > currentValueRef.current ? 1 : -1;
        currentValueRef.current = nextValue;
        setDisplay({ value: nextValue, direction });
        playClickRef.current(1);
        onChangeRef.current?.(nextValue);
      }
    });
  }, [floatIndex, maxIndex, min, syncTicks]);

  useEffect(() => {
    if (controlledValue === undefined) return;
    const clampedVal = clamp(controlledValue, min, max);
    if (clampedVal !== currentValueRef.current && !dragRef.current.active) {
      const direction: 1 | -1 = clampedVal > currentValueRef.current ? 1 : -1;
      currentValueRef.current = clampedVal;
      setDisplay({ value: clampedVal, direction });
      springTo(clampedVal - min);
    }
  }, [controlledValue, dragRef, min, max, springTo]);

  useEffect(() => {
    return () => {
      if (wheelSnapTimerRef.current !== null) {
        window.clearTimeout(wheelSnapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (dragRef.current.active) return;
      stopAnimation();
      if (wheelSnapTimerRef.current !== null) {
        window.clearTimeout(wheelSnapTimerRef.current);
      }

      const rawDelta =
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const pixelDelta = e.deltaMode === 1 ? rawDelta * 16 : rawDelta;
      const currentRaw = rubber.invert(floatIndex.get());
      floatIndex.set(rubber.apply(currentRaw + pixelDelta / TICK_PITCH));

      wheelSnapTimerRef.current = window.setTimeout(() => {
        wheelSnapTimerRef.current = null;
        springTo(Math.round(clamp(floatIndex.get(), 0, maxIndex)));
      }, WHEEL_SNAP_DEBOUNCE_MS);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [dragRef, floatIndex, maxIndex, rubber, springTo, stopAnimation]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelSnapTimerRef.current !== null) {
      window.clearTimeout(wheelSnapTimerRef.current);
      wheelSnapTimerRef.current = null;
    }
    handlers.onPointerDown(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = step;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -step;
    else if (e.key === "Home") {
      e.preventDefault();
      springTo(0);
      return;
    } else if (e.key === "End") {
      e.preventDefault();
      springTo(maxIndex);
      return;
    } else return;

    e.preventDefault();
    springTo(clamp(currentValueRef.current - min + delta, 0, maxIndex));
  };

  const formattedValue = formatPadded(display.value, digitCount);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={display.value}
      aria-valuetext={formattedValue}
      onPointerDown={handlePointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onKeyDown={handleKeyDown}
      style={{
        height: TOTAL_VISUAL_HEIGHT,
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
      className={[
        "relative w-full max-w-[360px] select-none outline-none",
        `${FOCUS_RING_CLASS} focus-visible:ring-offset-8 rounded-2xl`,
        isDragging ? "cursor-grabbing" : "cursor-grab",
        className,
      ].join(" ")}
    >
      {curveOverlay && (
        <svg
          aria-hidden="true"
          viewBox="-160 0 320 50"
          className="pointer-events-none absolute inset-x-0 z-30 mx-auto h-[50px] w-[320px] overflow-visible"
          style={{ top: TRACK_TOP }}
        >
          <path
            d={Array.from({ length: 65 }, (_, i) => {
              const x = -155 + (i / 64) * 310;
              const h = 12 + 38 * gaussianFactor(Math.abs(x), SIGMA);
              return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(50 - h).toFixed(1)}`;
            }).join(" ")}
            fill="none"
            stroke={COLORS.obsidian}
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity="0.55"
          />
          <text
            x="88"
            y="10"
            fill={COLORS.muted}
            fontSize="9"
            fontWeight="600"
            fontFamily={FONT_STACK}
          >
            σ=78px · 0.25x
          </text>
        </svg>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 overflow-visible"
        style={{ top: TRACK_TOP, height: MAX_TICK_HEIGHT }}
      >
        {Array.from({ length: SLOT_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              position: "absolute",
              left: "50%",
              bottom: 0,
              width: TICK_WIDTH,
              height: MAX_TICK_HEIGHT,
              marginLeft: -TICK_WIDTH / 2,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
        style={{ filter: UNIFIED_SHADOW }}
      >
        <div
          className="flex items-center justify-center rounded-full"
          style={{
            width: PILL_WIDTH,
            height: PILL_HEIGHT,
            backgroundColor: COLORS.obsidian,
          }}
        >
          <OdometerValue
            value={formattedValue}
            direction={display.direction}
            fontSize={18}
            slotHeight={26}
            charWidth="11.5px"
            className="text-[var(--hardware-ink)]"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: STEM_WIDTH,
            height: STEM_HEIGHT,
            marginTop: -STEM_OVERLAP_INTO_PILL,
            backgroundColor: COLORS.obsidian,
            fontFamily: FONT_STACK,
          }}
        />
      </div>
    </div>
  );
}
