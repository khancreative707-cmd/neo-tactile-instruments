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
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
  mixTickRgb,
  useInertialDrag,
  useRubberBand,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

export interface InertialDrumPickerProps {
  min?: number;
  max?: number;
  defaultValue?: number;
  onChange?: (val: number) => void;
  unit?: string;
}

const TICK_PITCH = 13;
const TICK_THICKNESS = 4.5;
const MIN_TICK_LEN = 10;
const MAX_TICK_LEN = 26;
const SIGMA = 44;
const FADE_RADIUS = 84;
const VIRTUAL_RADIUS = 8;
const SLOT_COUNT = VIRTUAL_RADIUS * 2 + 1;
const DRUM_HEIGHT = 188;

/**
 * 08 / DRUM PICKER
 * Vertical counterpart to the linear ruler: fixed center matte-black capsule
 * flanked by left/right columns of horizontal ticks rolling with inertial momentum.
 */
export function InertialDrumPicker({
  min = 0,
  max = 59,
  defaultValue = 24,
  onChange,
  unit = "",
}: InertialDrumPickerProps) {
  const maxIndex = Math.max(1, max - min);
  const initialVal = clamp(defaultValue, min, max);
  const [display, setDisplay] = useState<{ val: number; dir: 1 | -1 }>({
    val: initialVal,
    dir: 1,
  });

  const floatIndex = useMotionValue(initialVal - min);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftTickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rightTickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const wheelTimerRef = useRef<number | null>(null);
  const curRef = useRef(initialVal);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const rubber = useRubberBand(0, maxIndex);
  const { isDragging, springTo, stopAnimation, dragRef, handlers } =
    useInertialDrag({
      motionValue: floatIndex,
      min: 0,
      max: maxIndex,
      pixelsPerUnit: TICK_PITCH,
      axis: "y",
      invertDirection: true,
    });

  const syncTicks = useCallback(
    (liveIdx: number) => {
      const centerIdx = Math.round(liveIdx);
      for (let slot = -VIRTUAL_RADIUS; slot <= VIRTUAL_RADIUS; slot++) {
        const idx = centerIdx + slot;
        const lEl = leftTickRefs.current[slot + VIRTUAL_RADIUS];
        const rEl = rightTickRefs.current[slot + VIRTUAL_RADIUS];
        if (!lEl || !rEl) continue;

        if (idx < 0 || idx > maxIndex) {
          lEl.style.opacity = "0";
          rEl.style.opacity = "0";
          continue;
        }

        const offsetY = (idx - liveIdx) * TICK_PITCH;
        const d = Math.abs(offsetY);
        const factor = gaussianFactor(d, SIGMA);
        const len = MIN_TICK_LEN + (MAX_TICK_LEN - MIN_TICK_LEN) * factor;
        const scaleX = len / MAX_TICK_LEN;
        const opacity =
          d >= FADE_RADIUS ? 0 : Math.max(0, 1 - Math.pow(d / FADE_RADIUS, 1.5));
        const bg = mixTickRgb(factor * 0.45, "mid", tokens);

        const tf = `translate3d(0, ${offsetY.toFixed(
          2
        )}px, 0) scaleX(${scaleX.toFixed(4)})`;
        lEl.style.transform = tf;
        rEl.style.transform = tf;
        lEl.style.opacity = opacity.toFixed(3);
        rEl.style.opacity = opacity.toFixed(3);
        lEl.style.backgroundColor = bg;
        rEl.style.backgroundColor = bg;
      }
    },
    [maxIndex, tokens]
  );

  useLayoutEffect(() => {
    syncTicks(floatIndex.get());
  }, [floatIndex, syncTicks]);

  useEffect(() => {
    return floatIndex.on("change", (latest) => {
      syncTicks(latest);
      const snapped = Math.round(clamp(latest, 0, maxIndex));
      const nextVal = min + snapped;
      if (nextVal !== curRef.current) {
        const dir: 1 | -1 = nextVal > curRef.current ? 1 : -1;
        curRef.current = nextVal;
        setDisplay({ val: nextVal, dir });
        playClickRef.current(0.9);
        onChangeRef.current?.(nextVal);
      }
    });
  }, [floatIndex, maxIndex, min, syncTicks]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (dragRef.current.active) return;
      stopAnimation();
      if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);

      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const raw = rubber.invert(floatIndex.get()) + px / TICK_PITCH;
      floatIndex.set(rubber.apply(raw));

      wheelTimerRef.current = window.setTimeout(() => {
        wheelTimerRef.current = null;
        springTo(Math.round(clamp(floatIndex.get(), 0, maxIndex)));
      }, 110);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [dragRef, floatIndex, maxIndex, rubber, springTo, stopAnimation]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      springTo(clamp(curRef.current - min + step, 0, maxIndex));
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      springTo(clamp(curRef.current - min - step, 0, maxIndex));
    }
  };

  const formatted = `${String(display.val).padStart(2, "0")}${unit}`;

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label="Inertial vertical drum picker"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={display.val}
      onPointerDown={(e) => {
        if (wheelTimerRef.current !== null) {
          window.clearTimeout(wheelTimerRef.current);
          wheelTimerRef.current = null;
        }
        handlers.onPointerDown(e);
      }}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onKeyDown={onKeyDown}
      style={{
        height: DRUM_HEIGHT,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative flex w-[184px] items-center justify-center rounded-3xl select-none outline-none",
        "focus-visible:ring-2 focus-visible:ring-black/15 focus-visible:ring-offset-4",
        isDragging ? "cursor-grabbing" : "cursor-ns-resize",
      ].join(" ")}
    >
      {/* Left Vertical Column of Horizontal Capsule Ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative h-full w-9 overflow-visible"
      >
        {Array.from({ length: SLOT_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              leftTickRefs.current[i] = node;
            }}
            style={{
              position: "absolute",
              right: 0,
              top: "50%",
              marginTop: -TICK_THICKNESS / 2,
              width: MAX_TICK_LEN,
              height: TICK_THICKNESS,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "right center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>

      {/* Center Matte-Black Frame with Horizontal Needle Notches */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-20 mx-1.5 flex items-center"
        style={{ filter: UNIFIED_SHADOW }}
      >
        <div
          style={{
            width: 10,
            height: 5,
            borderRadius: 9999,
            backgroundColor: COLORS.obsidian,
            marginRight: -3,
          }}
        />
        <div
          className="flex items-center justify-center rounded-full"
          style={{
            width: 78,
            height: 42,
            backgroundColor: COLORS.obsidian,
          }}
        >
          <OdometerValue
            value={formatted}
            direction={display.dir}
            fontSize={18}
            slotHeight={26}
            charWidth="11.5px"
            className="text-[var(--hardware-ink)]"
          />
        </div>
        <div
          style={{
            width: 10,
            height: 5,
            borderRadius: 9999,
            backgroundColor: COLORS.obsidian,
            marginLeft: -3,
          }}
        />
      </div>

      {/* Right Vertical Column of Horizontal Capsule Ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative h-full w-9 overflow-visible"
      >
        {Array.from({ length: SLOT_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              rightTickRefs.current[i] = node;
            }}
            style={{
              position: "absolute",
              left: 0,
              top: "50%",
              marginTop: -TICK_THICKNESS / 2,
              width: MAX_TICK_LEN,
              height: TICK_THICKNESS,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "left center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>
    </div>
  );
}
