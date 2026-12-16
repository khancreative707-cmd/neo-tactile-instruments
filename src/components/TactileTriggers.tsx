import { useCallback, useEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  type AnimationPlaybackControls,
} from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  FONT_STACK,
  PRESS_SHADOW,
  PRESS_SPRING,
  UNIFIED_SHADOW,
  clamp,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

/* -------------------------------------------------------------------------- */
/* 09A / PRIMARY TACTILE ACTION PILL                                          */
/* -------------------------------------------------------------------------- */

export interface TactileActionPillProps {
  label?: string;
  onClick?: () => void;
}

/**
 * 09A / PRIMARY TACTILE PILL
 * Matte-black capsule with unified soft shadow, scale(0.96) spring press,
 * and subtle shadow tightening on press.
 */
export function TactileActionPill({
  label = "CALIBRATE",
  onClick,
}: TactileActionPillProps) {
  const [pressed, setPressed] = useState(false);
  const [pulseCount, setPulseCount] = useState(0);
  const { playClick } = useTactileSound();

  return (
    <motion.button
      type="button"
      onPointerDown={() => {
        setPressed(true);
        playClick(0.9);
      }}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onClick={() => {
        setPulseCount((c) => c + 1);
        onClick?.();
      }}
      animate={{
        scale: pressed ? 0.96 : 1,
        filter: pressed ? PRESS_SHADOW : UNIFIED_SHADOW,
      }}
      transition={PRESS_SPRING}
      style={{
        backgroundColor: COLORS.obsidian,
        color: COLORS.hardwareInk,
        fontFamily: FONT_STACK,
      }}
      className="relative inline-flex h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full px-7 text-[13px] font-semibold tracking-wider select-none outline-none focus-visible:ring-2 focus-visible:ring-black/20 focus-visible:ring-offset-4"
    >
      <span>{label}</span>
      {pulseCount > 0 && (
        <span className="text-[11px] font-semibold opacity-55 tabular-nums">
          #{String(pulseCount).padStart(2, "0")}
        </span>
      )}
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* 09B / HOLD-TO-CONFIRM PILL                                                 */
/* -------------------------------------------------------------------------- */

const HOLD_TICK_COUNT = 16;
const HOLD_DURATION_MS = 900;

export interface HoldToConfirmPillProps {
  idleLabel?: string;
  doneLabel?: string;
  onConfirm?: () => void;
}

/**
 * 09B / HOLD-TO-CONFIRM PILL
 * Holding fills a bottom/surrounding row of #CFCFCF ticks rapidly into
 * crisp matte obsidian; releasing early springs smoothly back to zero,
 * while completing triggers a mechanical DONE confirmation snap.
 */
export function HoldToConfirmPill({
  idleLabel = "HOLD TO ARM",
  doneLabel = "DONE",
  onConfirm,
}: HoldToConfirmPillProps) {
  const [isHolding, setIsHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const progress = useMotionValue(0);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rafRef = useRef<number | null>(null);
  const springAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const startTsRef = useRef(0);
  const lastFilledCountRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  const { playClick, playConfirm } = useTactileSound();
  const playClickRef = useRef(playClick);
  const playConfirmRef = useRef(playConfirm);
  playClickRef.current = playClick;
  playConfirmRef.current = playConfirm;
  const { tokens } = useThemeTokens();

  const syncTicks = useCallback((p: number) => {
    const exactFilled = p * HOLD_TICK_COUNT;
    for (let i = 0; i < HOLD_TICK_COUNT; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const local = clamp(exactFilled - i, 0, 1);
      const scaleY = 0.65 + 0.55 * local;
      el.style.transform = `scaleY(${scaleY.toFixed(3)})`;
      el.style.backgroundColor =
        local > 0.5 ? tokens.tickActive : tokens.tickIdle;
      el.style.opacity = (0.45 + 0.55 * local).toFixed(3);
    }
  }, [tokens]);

  useEffect(() => {
    return progress.on("change", (p) => {
      syncTicks(p);
      const count = Math.floor(p * HOLD_TICK_COUNT);
      if (count > lastFilledCountRef.current && count < HOLD_TICK_COUNT) {
        playClickRef.current(0.65);
      }
      lastFilledCountRef.current = count;
    });
  }, [progress, syncTicks]);

  useEffect(() => {
    syncTicks(0);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (resetTimerRef.current !== null) clearTimeout(resetTimerRef.current);
      springAnimRef.current?.stop();
    };
  }, [syncTicks]);

  const startHold = () => {
    if (confirmed) return;
    springAnimRef.current?.stop();
    if (resetTimerRef.current !== null) clearTimeout(resetTimerRef.current);

    setIsHolding(true);
    const startP = progress.get();
    startTsRef.current = performance.now() - startP * HOLD_DURATION_MS;

    const tick = (now: number) => {
      const p = clamp((now - startTsRef.current) / HOLD_DURATION_MS, 0, 1);
      progress.set(p);
      if (p >= 1) {
        rafRef.current = null;
        setIsHolding(false);
        setConfirmed(true);
        playConfirmRef.current();
        onConfirm?.();
        resetTimerRef.current = window.setTimeout(() => {
          setConfirmed(false);
          springAnimRef.current = animate(progress, 0, {
            type: "spring",
            stiffness: 340,
            damping: 32,
          });
        }, 1400);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const cancelHold = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!confirmed) {
      setIsHolding(false);
      springAnimRef.current?.stop();
      springAnimRef.current = animate(progress, 0, {
        type: "spring",
        stiffness: 380,
        damping: 30,
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <motion.button
        type="button"
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          startHold();
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          cancelHold();
        }}
        onPointerCancel={cancelHold}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") {
            cancelHold();
          }
        }}
        animate={{
          scale: isHolding ? 0.96 : confirmed ? [1, 1.04, 1] : 1,
          filter: isHolding ? PRESS_SHADOW : UNIFIED_SHADOW,
        }}
        transition={PRESS_SPRING}
        style={{
          minWidth: 144,
          height: 44,
          backgroundColor: COLORS.obsidian,
          color: COLORS.hardwareInk,
          touchAction: "none",
          fontFamily: FONT_STACK,
        }}
        className="relative inline-flex cursor-pointer items-center justify-center rounded-full px-6 outline-none focus-visible:ring-2 focus-visible:ring-black/20 focus-visible:ring-offset-4"
      >
        <OdometerValue
          value={confirmed ? doneLabel : idleLabel}
          direction={confirmed ? 1 : -1}
          fontSize={12}
          slotHeight={18}
          charWidth="8.2px"
          className="tracking-wider text-[var(--hardware-ink)]"
        />
      </motion.button>

      {/* Progress Micro-Tick Row */}
      <div
        aria-hidden="true"
        className="flex h-3.5 items-center justify-center gap-1.5"
      >
        {Array.from({ length: HOLD_TICK_COUNT }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              width: 4,
              height: 11,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>
    </div>
  );
}
