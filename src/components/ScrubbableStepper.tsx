import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { motion, useMotionValue } from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  PRESS_SHADOW,
  PRESS_SPRING,
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
  useInertialDrag,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";

export interface ScrubbableStepperProps {
  min?: number;
  max?: number;
  defaultValue?: number;
  onChange?: (val: number) => void;
}

const PILL_W = 132;
const PILL_H = 46;
const SCRUB_PITCH = 10; // px per unit when dragging on the pill
const TICK_COUNT = 15;
const TICK_PITCH = 11;

/**
 * 06 / SCRUBBABLE STEPPER
 * 132x46 matte-black capsule with - / + triggers and central OdometerValue.
 * Clicking steps by 1; dragging horizontally directly on the pill scrubs values
 * while subtle Gaussian tick marks emerge beneath the pill.
 */
export function ScrubbableStepper({
  min = 0,
  max = 99,
  defaultValue = 12,
  onChange,
}: ScrubbableStepperProps) {
  const initial = clamp(defaultValue, min, max);
  const [display, setDisplay] = useState<{ val: number; dir: 1 | -1 }>({
    val: initial,
    dir: 1,
  });
  const [isPressed, setIsPressed] = useState(false);

  const floatVal = useMotionValue(initial);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curRef = useRef(initial);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const { isDragging, springTo, dragRef, handlers } = useInertialDrag({
    motionValue: floatVal,
    min,
    max,
    pixelsPerUnit: SCRUB_PITCH,
    axis: "x",
    invertDirection: false,
    decaySeconds: 0.16,
  });

  const syncTicks = useCallback((liveVal: number) => {
    const center = Math.round(liveVal);
    const half = Math.floor(TICK_COUNT / 2);
    for (let i = 0; i < TICK_COUNT; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const slot = i - half;
      const tickVal = center + slot;
      if (tickVal < min || tickVal > max) {
        el.style.opacity = "0";
        continue;
      }
      const offsetX = (tickVal - liveVal) * TICK_PITCH;
      const d = Math.abs(offsetX);
      const factor = gaussianFactor(d, 38);
      const scaleY = 0.45 + 0.55 * factor;
      const opacity = Math.max(0, 1 - Math.pow(d / 82, 1.5));
      el.style.transform = `translate3d(${offsetX.toFixed(
        2
      )}px, 0, 0) scaleY(${scaleY.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(3);
    }
  }, [max, min]);

  useLayoutEffect(() => {
    syncTicks(floatVal.get());
  }, [floatVal, syncTicks]);

  useEffect(() => {
    return floatVal.on("change", (latest) => {
      syncTicks(latest);
      const snapped = Math.round(clamp(latest, min, max));
      if (snapped !== curRef.current) {
        const dir: 1 | -1 = snapped > curRef.current ? 1 : -1;
        curRef.current = snapped;
        setDisplay({ val: snapped, dir });
        playClickRef.current(0.85);
        onChangeRef.current?.(snapped);
      }
    });
  }, [floatVal, max, min, syncTicks]);

  const startCoordRef = useRef(0);
  const movedRef = useRef(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    startCoordRef.current = e.clientX;
    movedRef.current = false;
    setIsPressed(true);
    handlers.onPointerDown(e);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active && Math.abs(e.clientX - startCoordRef.current) > 4) {
      movedRef.current = true;
    }
    handlers.onPointerMove(e);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsPressed(false);
    const wasMoved = movedRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    handlers.onPointerUp(e);

    // If user clicked (didn't drag) on left or right zone, step by 1
    if (!wasMoved) {
      if (relX < rect.width * 0.36) {
        springTo(clamp(curRef.current - 1, min, max));
      } else if (relX > rect.width * 0.64) {
        springTo(clamp(curRef.current + 1, min, max));
      }
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      springTo(clamp(curRef.current + step, min, max));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      springTo(clamp(curRef.current - step, min, max));
    }
  };

  const formatted = String(display.val).padStart(2, "0");

  return (
    <div className="relative flex flex-col items-center">
      {/* Main Matte-Black Scrubbable Pill */}
      <motion.div
        role="spinbutton"
        tabIndex={0}
        aria-label="Scrubbable stepper counter"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={display.val}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        animate={{
          scale: isPressed ? 0.96 : 1,
          filter: isPressed ? PRESS_SHADOW : UNIFIED_SHADOW,
        }}
        transition={PRESS_SPRING}
        style={{
          width: PILL_W,
          height: PILL_H,
          backgroundColor: COLORS.obsidian,
          touchAction: "none",
          userSelect: "none",
        }}
        className={[
          "relative z-10 flex items-center justify-between rounded-full px-3.5 outline-none",
          "focus-visible:ring-2 focus-visible:ring-black/20 focus-visible:ring-offset-6",
          isDragging ? "cursor-grabbing" : "cursor-ew-resize",
        ].join(" ")}
      >
        {/* Minus Icon */}
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100"
          style={{ color: COLORS.hardwareInk }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <line x1="3" y1="7" x2="11" y2="7" />
          </svg>
        </span>

        {/* Center Rolling Odometer */}
        <OdometerValue
          value={formatted}
          direction={display.dir}
          fontSize={18}
          slotHeight={26}
          charWidth="11.5px"
          className="text-[var(--hardware-ink)]"
        />

        {/* Plus Icon */}
        <span
          aria-hidden="true"
          className="flex h-7 w-7 items-center justify-center rounded-full opacity-75 transition-opacity hover:opacity-100"
          style={{ color: COLORS.hardwareInk }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <line x1="3" y1="7" x2="11" y2="7" />
            <line x1="7" y1="3" x2="7" y2="11" />
          </svg>
        </span>
      </motion.div>

      {/* Emerging Scrub Ticks Underneath */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{
          opacity: isDragging ? 1 : 0,
          y: isDragging ? 10 : 2,
          scaleY: isDragging ? 1 : 0.6,
        }}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
        className="pointer-events-none relative flex h-4 w-[160px] items-start justify-center overflow-hidden"
      >
        {Array.from({ length: TICK_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              position: "absolute",
              left: "50%",
              top: 0,
              width: 4,
              height: 14,
              marginLeft: -2,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "top center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </motion.div>
    </div>
  );
}
