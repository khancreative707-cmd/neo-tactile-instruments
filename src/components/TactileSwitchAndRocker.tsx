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
  clamp,
  gaussianFactor,
  mixTickRgb,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

/* -------------------------------------------------------------------------- */
/* 05A / TACTILE TOGGLE SWITCH                                                */
/* -------------------------------------------------------------------------- */

const SW_W = 84;
const SW_H = 42;
const SW_PAD = 4;
const SW_THUMB_W = 42;
const SW_THUMB_H = 34;
const SW_TRAVEL = SW_W - SW_PAD * 2 - SW_THUMB_W; // 34px

export interface TactileSwitchProps {
  defaultChecked?: boolean;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  "aria-label"?: string;
}

/**
 * 05A / TACTILE SWITCH
 * 84x42 recessed pill track with interior micro-ticks and draggable
 * matte-black capsule thumb containing rolling ON / OFF odometer text.
 */
export function TactileSwitch({
  defaultChecked = false,
  checked: controlledChecked,
  onChange,
  "aria-label": ariaLabel = "Tactile toggle switch",
}: TactileSwitchProps) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const isChecked =
    controlledChecked !== undefined ? controlledChecked : internalChecked;
  const [isPressed, setIsPressed] = useState(false);

  const progress = useMotionValue(isChecked ? 1 : 0);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const isCheckedRef = useRef(isChecked);
  isCheckedRef.current = isChecked;

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const syncVisuals = useCallback((p: number) => {
    const x = p * SW_TRAVEL;
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
    const thumbCenter = SW_PAD + x + SW_THUMB_W / 2;
    const tickCount = 7;
    for (let i = 0; i < tickCount; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tickX = 14 + (i / (tickCount - 1)) * (SW_W - 28);
      const d = Math.abs(tickX - thumbCenter);
      const underThumb = gaussianFactor(d, 16);
      el.style.transform = `scaleY(${(1 - 0.45 * underThumb).toFixed(4)})`;
      el.style.opacity = (0.85 - 0.65 * underThumb).toFixed(4);
    }
  }, []);

  useLayoutEffect(() => {
    syncVisuals(progress.get());
  }, [progress, syncVisuals]);

  useEffect(() => {
    return progress.on("change", syncVisuals);
  }, [progress, syncVisuals]);

  const commit = useCallback(
    (next: boolean, velocity = 0) => {
      if (next !== isCheckedRef.current) {
        if (controlledChecked === undefined) setInternalChecked(next);
        playClickRef.current(1);
        onChange?.(next);
      }
      animRef.current?.stop();
      animRef.current = animate(progress, next ? 1 : 0, {
        ...DETENT_SPRING,
        velocity,
      });
    },
    [controlledChecked, onChange, progress]
  );

  useEffect(() => {
    if (controlledChecked === undefined) return;
    animRef.current?.stop();
    animRef.current = animate(
      progress,
      controlledChecked ? 1 : 0,
      DETENT_SPRING
    );
  }, [controlledChecked, progress]);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startProgress: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startProgress: 0,
    moved: false,
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animRef.current?.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startProgress: progress.get(),
      moved: false,
    };
    setIsPressed(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 3) d.moved = true;
    const nextP = clamp(d.startProgress + dx / SW_TRAVEL, -0.08, 1.08);
    progress.set(nextP);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    d.pointerId = -1;
    setIsPressed(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!d.moved) {
      commit(!isCheckedRef.current);
    } else {
      commit(progress.get() >= 0.5);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      commit(!isCheckedRef.current);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      commit(true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      commit(false);
    }
  };

  return (
    <div
      role="switch"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-checked={isChecked}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      style={{
        width: SW_W,
        height: SW_H,
        padding: SW_PAD,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative flex items-center rounded-full select-none outline-none",
        "focus-visible:ring-2 focus-visible:ring-black/15 focus-visible:ring-offset-4",
        isPressed ? "cursor-grabbing" : "cursor-pointer",
      ].join(" ")}
    >
      {/* Interior Micro-Ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-[14px]"
      >
        {Array.from({ length: 7 }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              width: 4,
              height: 12,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "center center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>

      {/* Draggable Matte-Obsidian Thumb */}
      <div
        ref={thumbRef}
        aria-hidden="true"
        style={{
          filter: UNIFIED_SHADOW,
          willChange: "transform",
          zIndex: 10,
        }}
        className="pointer-events-none"
      >
        <motion.div
          animate={{ scale: isPressed ? 0.96 : 1 }}
          transition={PRESS_SPRING}
          style={{
            width: SW_THUMB_W,
            height: SW_THUMB_H,
            backgroundColor: COLORS.obsidian,
          }}
          className="flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={isChecked ? "ON" : "OFF"}
            direction={isChecked ? 1 : -1}
            fontSize={11}
            slotHeight={16}
            charWidth="8px"
            className="tracking-wider text-[var(--hardware-ink)]"
          />
        </motion.div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 05B / 3-WAY DETENT ROCKER                                                  */
/* -------------------------------------------------------------------------- */

export type RockerLevel = "LOW" | "MID" | "HIGH";
const LEVELS: RockerLevel[] = ["LOW", "MID", "HIGH"];

const RK_W = 192;
const RK_H = 42;
const RK_PAD = 4;
const RK_THUMB_W = 62;
const RK_THUMB_H = 34;
const RK_STEP_PX = (RK_W - RK_PAD * 2 - RK_THUMB_W) / 2; // 61px per step

export interface DetentRockerProps {
  defaultValue?: RockerLevel;
  value?: RockerLevel;
  onChange?: (level: RockerLevel) => void;
}

/**
 * 05B / 3-WAY DETENT ROCKER
 * 3-stop horizontal rocker with tactile detent magnetic wells between LOW / MID / HIGH.
 */
export function DetentRocker({
  defaultValue = "MID",
  value: controlledValue,
  onChange,
}: DetentRockerProps) {
  const [internalIdx, setInternalIdx] = useState(
    Math.max(0, LEVELS.indexOf(defaultValue))
  );
  const activeIdx =
    controlledValue !== undefined
      ? Math.max(0, LEVELS.indexOf(controlledValue))
      : internalIdx;
  const [isDragging, setIsDragging] = useState(false);

  const floatStop = useMotionValue(activeIdx);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const notchRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curIdxRef = useRef(activeIdx);

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const syncVisuals = useCallback((stop: number) => {
    const x = stop * RK_STEP_PX;
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    }
    for (let i = 0; i < 3; i++) {
      const el = notchRefs.current[i];
      if (!el) continue;
      const prox = gaussianFactor(Math.abs(stop - i), 0.35);
      el.style.backgroundColor = mixTickRgb(prox * 0.4, "mid", tokens);
      el.style.transform = `scaleY(${(1 - 0.3 * prox).toFixed(3)})`;
    }
  }, [tokens]);

  useLayoutEffect(() => {
    syncVisuals(floatStop.get());
  }, [floatStop, syncVisuals]);

  useEffect(() => {
    return floatStop.on("change", (latest) => {
      syncVisuals(latest);
      const nearest = Math.round(clamp(latest, 0, 2));
      if (nearest !== curIdxRef.current) {
        curIdxRef.current = nearest;
        if (controlledValue === undefined) setInternalIdx(nearest);
        playClickRef.current(1.05);
        onChange?.(LEVELS[nearest]);
      }
    });
  }, [controlledValue, floatStop, onChange, syncVisuals]);

  const springToStop = useCallback(
    (stop: number) => {
      animRef.current?.stop();
      const target = Math.round(clamp(stop, 0, 2));
      animRef.current = animate(floatStop, target, DETENT_SPRING);
    },
    [floatStop]
  );

  useEffect(() => {
    if (controlledValue === undefined) return;
    const idx = Math.max(0, LEVELS.indexOf(controlledValue));
    if (idx !== curIdxRef.current) {
      curIdxRef.current = idx;
      springToStop(idx);
    }
  }, [controlledValue, springToStop]);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startStop: activeIdx,
    moved: false,
  });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animRef.current?.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startStop: floatStop.get(),
      moved: false,
    };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 4) d.moved = true;

    const raw = clamp(d.startStop + dx / RK_STEP_PX, -0.1, 2.1);
    // Subtle magnetic detent pull toward integer stops 0, 1, 2
    const detentPull = -0.08 * Math.sin(raw * Math.PI * 2);
    floatStop.set(raw + detentPull);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    d.pointerId = -1;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!d.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      const rel = clamp((e.clientX - rect.left) / rect.width, 0, 0.999);
      springToStop(Math.floor(rel * 3));
    } else {
      springToStop(Math.round(floatStop.get()));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      springToStop(curIdxRef.current + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      springToStop(curIdxRef.current - 1);
    }
  };

  return (
    <div
      role="radiogroup"
      tabIndex={0}
      aria-label="3-way detent rocker"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      style={{
        width: RK_W,
        height: RK_H,
        padding: RK_PAD,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative flex items-center rounded-full select-none outline-none",
        "focus-visible:ring-2 focus-visible:ring-black/15 focus-visible:ring-offset-4",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Background labels & detent notches */}
      <div className="pointer-events-none relative z-0 grid w-full grid-cols-3 items-center text-center text-[11px] font-semibold tracking-wider">
        {LEVELS.map((lvl, i) => (
          <div key={lvl} className="relative flex items-center justify-center">
            <span
              style={{
                color: activeIdx === i ? "transparent" : COLORS.muted,
                transition: "color 120ms ease",
              }}
            >
              {lvl}
            </span>
            <div
              ref={(node) => {
                notchRefs.current[i] = node;
              }}
              style={{
                position: "absolute",
                bottom: -11,
                width: 4,
                height: 4,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
              }}
            />
          </div>
        ))}
      </div>

      {/* Sliding Matte-Black Thumb */}
      <div
        ref={thumbRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: RK_PAD,
          top: RK_PAD,
          zIndex: 10,
          filter: UNIFIED_SHADOW,
          willChange: "transform",
        }}
        className="pointer-events-none"
      >
        <motion.div
          animate={{ scale: isDragging ? 0.96 : 1 }}
          transition={PRESS_SPRING}
          style={{
            width: RK_THUMB_W,
            height: RK_THUMB_H,
            backgroundColor: COLORS.obsidian,
          }}
          className="flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={LEVELS[activeIdx]}
            fontSize={11}
            slotHeight={16}
            charWidth="8.5px"
            className="tracking-wider text-[var(--hardware-ink)]"
          />
        </motion.div>
      </div>
    </div>
  );
}
