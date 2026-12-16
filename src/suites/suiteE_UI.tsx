import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  type AnimationPlaybackControls,
} from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  DETENT_SPRING,
  FONT_STACK,
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
  getLocalCoords,
  mixTickRgb,
  useInertialDrag,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";
import { useTactileLab } from "../primitives/lab";

/* -------------------------------------------------------------------------- */
/* 33 / MAGNETIC OTP / PIN CAPSULE STRIP                                      */
/* -------------------------------------------------------------------------- */

export function MagneticOtpStrip() {
  const layoutId = useId();
  const [digits, setDigits] = useState<string[]>(["4", "8", "2", "", "", ""]);
  const [activeSlot, setActiveSlot] = useState(3);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { playClick, playConfirm } = useTactileSound();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      const next = [...digits];
      next[activeSlot] = e.key;
      setDigits(next);
      playClick(0.95);
      if (activeSlot < 5) {
        setActiveSlot(activeSlot + 1);
      } else {
        playConfirm();
      }
    } else if (e.key === "Backspace") {
      e.preventDefault();
      const next = [...digits];
      if (next[activeSlot]) {
        next[activeSlot] = "";
      } else if (activeSlot > 0) {
        next[activeSlot - 1] = "";
        setActiveSlot(activeSlot - 1);
      }
      setDigits(next);
      playClick(0.7);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveSlot(Math.max(0, activeSlot - 1));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveSlot(Math.min(5, activeSlot + 1));
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = Array.from({ length: 6 }, (_, i) => pasted[i] ?? "");
    setDigits(next);
    setActiveSlot(Math.min(5, pasted.length));
    playConfirm();
  };

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div
        onClick={() => inputRef.current?.focus()}
        className="relative flex cursor-text items-center gap-2.5"
      >
        {/* Hidden real input for keyboard & paste */}
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label="6-digit PIN code"
          value=""
          onChange={() => {}}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          className="sr-only"
        />

        {digits.map((d, i) => {
          const isActive = activeSlot === i;
          return (
            <div key={i} className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlot(i);
                  inputRef.current?.focus();
                  playClick(0.6);
                }}
                style={{
                  width: 38,
                  height: 48,
                  backgroundColor: isActive ? COLORS.obsidian : COLORS.well,
                  boxShadow: isActive ? "none" : COLORS.wellHighlight,
                  filter: isActive ? UNIFIED_SHADOW : "none",
                }}
                className="relative flex cursor-pointer items-center justify-center rounded-full transition-colors duration-150"
              >
                {isActive && (
                  <motion.div
                    layoutId={`otp-active-${layoutId}`}
                    transition={DETENT_SPRING}
                    style={{ backgroundColor: COLORS.obsidian }}
                    className="absolute inset-0 rounded-full"
                  />
                )}
                <span
                  className="relative z-10"
                  style={{ color: isActive ? COLORS.white : COLORS.obsidian }}
                >
                  <OdometerValue
                    value={d || "•"}
                    fontSize={16}
                    slotHeight={22}
                    charWidth="10px"
                  />
                </span>
              </button>

              {/* Micro-Tick Underline */}
              <motion.div
                animate={{
                  scaleX: isActive ? 1.5 : d ? 1 : 0.65,
                  backgroundColor: isActive || d ? COLORS.obsidian : COLORS.tick,
                }}
                transition={DETENT_SPRING}
                style={{ width: 12, height: 4, borderRadius: 9999 }}
              />
            </div>
          );
        })}
      </div>

      {/* Quick Demo Triggers */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setDigits(["9", "0", "4", "2", "1", "7"]);
            setActiveSlot(5);
            playConfirm();
          }}
          style={{
            backgroundColor: COLORS.well,
            color: COLORS.inkPrimary,
            boxShadow: COLORS.wellHighlight,
            fontFamily: FONT_STACK,
          }}
          className="cursor-pointer rounded-full px-3 py-1 text-[10px] font-semibold tracking-wider"
        >
          AUTOFILL
        </button>
        <button
          type="button"
          onClick={() => {
            setDigits(["", "", "", "", "", ""]);
            setActiveSlot(0);
            playClick(0.7);
            inputRef.current?.focus();
          }}
          style={{
            backgroundColor: COLORS.well,
            color: COLORS.muted,
            boxShadow: COLORS.wellHighlight,
            fontFamily: FONT_STACK,
          }}
          className="cursor-pointer rounded-full px-3 py-1 text-[10px] font-semibold tracking-wider"
        >
          CLEAR
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 34 / ELASTIC PULL-TO-REFRESH TENSION STRIP                                 */
/* -------------------------------------------------------------------------- */

const PTR_TICKS = 9;
const PTR_THRESHOLD = 78;
const PTR_PULL_TRIGGER = PTR_THRESHOLD * 0.75;

export function ElasticPullToRefresh() {
  const [status, setStatus] = useState<"PULL DOWN" | "RELEASE" | "SYNCING" | "SYNCED">(
    "PULL DOWN"
  );
  const pullY = useMotionValue(0);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const timersRef = useRef<number[]>([]);
  const statusRef = useRef(status);
  const { playClick, playConfirm } = useTactileSound();
  const playClickRef = useRef(playClick);
  const playConfirmRef = useRef(playConfirm);
  playClickRef.current = playClick;
  playConfirmRef.current = playConfirm;
  const { tokens } = useThemeTokens();

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const sync = useCallback((y: number) => {
    const c = clamp(y, 0, 120);
    if (contentRef.current) {
      contentRef.current.style.transform = `translate3d(0, ${c.toFixed(1)}px, 0)`;
    }
    const norm = c / PTR_PULL_TRIGGER;
    for (let i = 0; i < PTR_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      // Gaussian teardrop stretch along spine
      const tPos = i / (PTR_TICKS - 1);
      const teardrop = Math.exp(-Math.pow(tPos - 0.65, 2) / 0.18);
      const offsetY = tPos * c * 0.72;
      const scaleX = 0.5 + norm * 1.15 * teardrop;
      el.style.transform = `translate3d(0, ${offsetY.toFixed(1)}px, 0) scaleX(${scaleX.toFixed(
        3
      )})`;
      el.style.opacity = clamp(norm * 1.3, 0, 1).toFixed(3);
      el.style.backgroundColor = mixTickRgb(
        clamp(norm, 0, 1) * teardrop,
        "obsidian",
        tokens
      );
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(0);
  }, [sync]);

  useEffect(() => {
    return pullY.on("change", (y) => {
      sync(y);
      if (statusRef.current === "SYNCING") return;
      const next = y >= PTR_PULL_TRIGGER ? "RELEASE" : "PULL DOWN";
      if (next !== statusRef.current && statusRef.current !== "SYNCED") {
        statusRef.current = next;
        setStatus(next);
        if (next === "RELEASE") playClickRef.current(1.1);
      }
    });
  }, [pullY, sync]);

  const dragRef = useRef({ active: false, id: -1, startY: 0, scale: 1 });

  return (
    <div
      onPointerDown={(e) => {
        if (status === "SYNCING") return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        const scale = e.currentTarget.offsetHeight
          ? e.currentTarget.getBoundingClientRect().height / e.currentTarget.offsetHeight
          : 1;
        dragRef.current = { active: true, id: e.pointerId, startY: e.clientY, scale: scale || 1 };
        statusRef.current = "PULL DOWN";
        setStatus("PULL DOWN");
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.active || d.id !== e.pointerId) return;
        const dy = Math.max(0, (e.clientY - d.startY) / d.scale);
        // Elastic damping after threshold
        const damped =
          dy <= PTR_THRESHOLD
            ? dy * 0.75
            : PTR_THRESHOLD * 0.75 + (dy - PTR_THRESHOLD) * 0.25;
        pullY.set(damped);
      }}
      onPointerUp={(e) => {
        const d = dragRef.current;
        if (!d.active || d.id !== e.pointerId) return;
        d.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (pullY.get() >= PTR_PULL_TRIGGER) {
          statusRef.current = "SYNCING";
          setStatus("SYNCING");
          animRef.current = animate(pullY, 46, DETENT_SPRING);
          const t1 = window.setTimeout(() => {
            statusRef.current = "SYNCED";
            setStatus("SYNCED");
            playConfirmRef.current();
            animRef.current = animate(pullY, 0, DETENT_SPRING);
            const t2 = window.setTimeout(() => {
              statusRef.current = "PULL DOWN";
              setStatus("PULL DOWN");
            }, 1100);
            timersRef.current.push(t2);
          }, 850);
          timersRef.current.push(t1);
        } else {
          animRef.current = animate(pullY, 0, DETENT_SPRING);
        }
      }}
      onPointerCancel={(e) => {
        const d = dragRef.current;
        if (d.active && d.id === e.pointerId) {
          d.active = false;
          animRef.current = animate(pullY, 0, DETENT_SPRING);
        }
      }}
      style={{
        width: 224,
        height: 174,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
      }}
      className="relative flex cursor-ns-resize flex-col items-center overflow-hidden rounded-[26px] p-4 select-none"
    >
      {/* Vertical Teardrop Tick Spine */}
      <div className="pointer-events-none absolute top-3 flex flex-col items-center">
        {Array.from({ length: PTR_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              position: "absolute",
              width: 14,
              height: 4,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
      </div>

      {/* Pullable Surface Pill */}
      <div
        ref={contentRef}
        className="pointer-events-none relative z-10 mt-2 flex w-full flex-col items-center gap-3"
        style={{ willChange: "transform" }}
      >
        <motion.div
          animate={{ rotate: status === "SYNCING" ? 360 : 0 }}
          transition={
            status === "SYNCING"
              ? { repeat: Infinity, duration: 0.7, ease: "linear" }
              : { duration: 0.2 }
          }
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="flex h-9 items-center gap-2 rounded-full px-4"
        >
          <OdometerValue
            value={status}
            fontSize={11}
            slotHeight={15}
            charWidth="7.4px"
          />
        </motion.div>

        {/* Minimal Skeleton Capsule Bars */}
        <div className="flex w-full flex-col gap-2 px-2 opacity-50">
          <div
            className="h-2.5 w-3/4 rounded-full"
            style={{ backgroundColor: COLORS.tick }}
          />
          <div
            className="h-2.5 w-1/2 rounded-full"
            style={{ backgroundColor: COLORS.tick }}
          />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 35 / RADIAL ARC SPEED-DIAL FAB                                             */
/* -------------------------------------------------------------------------- */

const FAB_ACTIONS = [
  { id: "cut", label: "CUT", angle: -170 },
  { id: "copy", label: "COPY", angle: -140 },
  { id: "link", label: "LINK", angle: -110 },
  { id: "pin", label: "PIN", angle: -80 },
];
const FAB_RADIAL_TICKS = 13;

export function RadialSpeedDialFab() {
  const [open, setOpen] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [picked, setPicked] = useState<string>("PIN");
  const { playClick } = useTactileSound();
  const { tokens } = useThemeTokens();

  return (
    <div className="relative flex h-[176px] w-[220px] items-end justify-end p-3 select-none">
      {/* Radiating Ripple Ticks */}
      {FAB_RADIAL_TICKS > 0 &&
        Array.from({ length: FAB_RADIAL_TICKS }, (_, i) => {
          const deg = -175 + (i / (FAB_RADIAL_TICKS - 1)) * 100;
          const rad = (deg * Math.PI) / 180;
          const hoveredDeg =
            hoveredIdx !== null ? FAB_ACTIONS[hoveredIdx].angle : -999;
          const dDeg = Math.abs(deg - hoveredDeg);
          const ripple = open && hoveredIdx !== null ? gaussianFactor(dDeg, 20) : 0;
          const r = 64 + 6 * ripple;
          const x = Math.cos(rad) * r;
          const y = Math.sin(rad) * r;

          return (
            <motion.div
              key={i}
              animate={{
                opacity: open ? 0.45 + 0.55 * ripple : 0,
                scale: open ? 1 + 0.4 * ripple : 0.4,
                x,
                y,
                rotate: deg + 90,
                backgroundColor:
                  ripple > 0.4 ? tokens.tickActive : tokens.tickIdle,
              }}
              transition={DETENT_SPRING}
              style={{
                position: "absolute",
                right: 34,
                bottom: 31,
                width: 4,
                height: 10,
                borderRadius: 9999,
              }}
            />
          );
        })}

      {/* Quarter-Circle Arc Action Capsules */}
      <AnimatePresence>
        {open &&
          FAB_ACTIONS.map((act, i) => {
            const rad = (act.angle * Math.PI) / 180;
            const r = 104;
            const tx = Math.cos(rad) * r;
            const ty = Math.sin(rad) * r;
            const isHovered = hoveredIdx === i;
            const isSelected = picked === act.label;

            return (
              <motion.button
                key={act.id}
                type="button"
                initial={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
                animate={{
                  opacity: 1,
                  x: tx,
                  y: ty,
                  scale: isHovered ? 1.08 : 1,
                }}
                exit={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
                transition={{ ...DETENT_SPRING, delay: i * 0.025 }}
                onPointerEnter={() => setHoveredIdx(i)}
                onPointerLeave={() => setHoveredIdx(null)}
                onClick={() => {
                  setPicked(act.label);
                  playClick(1);
                }}
                style={{
                  position: "absolute",
                  right: 16,
                  bottom: 18,
                  backgroundColor: isSelected ? COLORS.obsidian : COLORS.well,
                  color: isSelected ? COLORS.white : COLORS.inkPrimary,
                  boxShadow: isSelected ? "none" : COLORS.wellHighlight,
                  filter: isSelected || isHovered ? UNIFIED_SHADOW : "none",
                  fontFamily: FONT_STACK,
                }}
                className="z-20 cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
              >
                {act.label}
              </motion.button>
            );
          })}
      </AnimatePresence>

      {/* Main Circular Trigger */}
      <motion.button
        type="button"
        aria-label="Toggle speed dial"
        onClick={() => {
          playClick(1);
          setOpen((o) => !o);
        }}
        whileTap={{ scale: 0.94 }}
        animate={{ rotate: open ? 45 : 0 }}
        transition={DETENT_SPRING}
        style={{
          width: 48,
          height: 48,
          backgroundColor: COLORS.obsidian,
          color: COLORS.hardwareInk,
          filter: UNIFIED_SHADOW,
        }}
        className="relative z-30 flex cursor-pointer items-center justify-center rounded-full"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <line x1="9" y1="3" x2="9" y2="15" />
          <line x1="3" y1="9" x2="15" y2="9" />
        </svg>
      </motion.button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 36 / SCRUBBABLE WORKFLOW MILESTONE RULER                                   */
/* -------------------------------------------------------------------------- */

const MS_STEPS = 5; // 1..5
const MS_TICKS = 25;
const MS_W = 280;

export function WorkflowMilestoneRuler() {
  const [step, setStep] = useState(3);
  const [isDragging, setIsDragging] = useState(false);

  const mvStep = useMotionValue(3); // 1..5
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(3);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const sync = useCallback((s: number) => {
    const c = clamp(s, 1, MS_STEPS);
    const x = ((c - 1) / (MS_STEPS - 1)) * MS_W;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }
    for (let i = 0; i < MS_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tx = (i / (MS_TICKS - 1)) * MS_W;
      const isMilestone = i % 6 === 0;
      const f = gaussianFactor(Math.abs(tx - x), 28);
      const baseH = isMilestone ? 22 : 12;
      const h = baseH + 18 * f;
      el.style.transform = `scaleY(${(h / 40).toFixed(3)})`;
      el.style.backgroundColor = tx <= x + 2 ? COLORS.obsidian : COLORS.tick;
    }
  }, []);

  useLayoutEffect(() => {
    sync(mvStep.get());
  }, [mvStep, sync]);

  useEffect(() => {
    return mvStep.on("change", (latest) => {
      sync(latest);
      const snapped = Math.round(clamp(latest, 1, MS_STEPS));
      if (snapped !== curRef.current) {
        curRef.current = snapped;
        setStep(snapped);
        playClickRef.current(1);
      }
    });
  }, [mvStep, sync]);

  const ptrId = useRef(-1);
  const stepFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 1;
    const local = getLocalCoords(el, cx, 0);
    const rel = clamp(local.x / local.width, 0, 1);
    return 1 + rel * (MS_STEPS - 1);
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Workflow milestone ruler"
      aria-valuemin={1}
      aria-valuemax={MS_STEPS}
      aria-valuenow={step}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        mvStep.set(stepFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        mvStep.set(stepFromX(e.clientX));
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        animRef.current = animate(mvStep, Math.round(mvStep.get()), DETENT_SPRING);
      }}
      onPointerCancel={(e) => {
        if (ptrId.current === e.pointerId) {
          ptrId.current = -1;
          setIsDragging(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          animate(mvStep, clamp(curRef.current + 1, 1, MS_STEPS), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvStep, clamp(curRef.current - 1, 1, MS_STEPS), DETENT_SPRING);
        }
      }}
      style={{ width: MS_W, height: 112, touchAction: "none" }}
      className={[
        "relative select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-pointer",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 flex items-end justify-between"
        style={{ top: 52, height: 40 }}
      >
        {Array.from({ length: MS_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: i % 6 === 0 ? 5 : 4,
              height: 40,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
            }}
          />
        ))}
      </div>

      <div
        ref={headRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-center"
        style={{ filter: UNIFIED_SHADOW, willChange: "transform" }}
      >
        <div
          className="flex h-[34px] items-center justify-center rounded-full px-3.5"
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            minWidth: 80,
          }}
        >
          <OdometerValue
            value={`STEP 0${step}`}
            fontSize={12}
            slotHeight={18}
            charWidth="7.4px"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 5,
            height: 68,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 37 / CENTER-FOCUS KINETIC TAG CAROUSEL                                     */
/* -------------------------------------------------------------------------- */

const TAGS = ["MINIMAL", "KINETIC", "ANALOG", "OPTICAL", "SPRING", "TACTILE"];
const TAG_PITCH = 98;

export function CenterFocusTagCarousel() {
  const [activeIdx, setActiveIdx] = useState(2);
  const mvIdx = useMotionValue(2);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curRef = useRef(2);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: mvIdx,
    min: 0,
    max: TAGS.length - 1,
    pixelsPerUnit: TAG_PITCH,
    axis: "x",
    invertDirection: true,
  });

  const sync = useCallback((live: number) => {
    const nearest = Math.round(clamp(live, 0, TAGS.length - 1));
    for (let i = 0; i < TAGS.length; i++) {
      const el = tagRefs.current[i];
      if (!el) continue;
      const offsetX = (i - live) * TAG_PITCH;
      const d = Math.abs(offsetX);
      const f = gaussianFactor(d, 72);
      const scale = 0.86 + 0.22 * f;
      const y = -6 * f;
      const op = Math.max(0.12, 1 - Math.pow(d / 175, 1.5));

      el.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${y.toFixed(
        1
      )}px, 0) translateX(-50%) scale(${scale.toFixed(3)})`;
      el.style.opacity = op.toFixed(3);
      el.style.backgroundColor = i === nearest ? tokens.hardwareBg : tokens.bgWell;
      el.style.color = i === nearest ? tokens.hardwareInk : tokens.inkMuted;
      el.style.boxShadow = i === nearest ? "none" : tokens.wellHighlight;
      el.style.filter = i === nearest ? tokens.hardwareShadow : "none";
      el.style.zIndex = i === nearest ? "20" : "10";
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(mvIdx.get());
  }, [mvIdx, sync]);

  useEffect(() => {
    return mvIdx.on("change", (latest) => {
      sync(latest);
      const next = Math.round(clamp(latest, 0, TAGS.length - 1));
      if (next !== curRef.current) {
        curRef.current = next;
        setActiveIdx(next);
        playClickRef.current(0.9);
      }
    });
  }, [mvIdx, sync]);

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Center-focus kinetic tag carousel"
        aria-valuemin={0}
        aria-valuemax={TAGS.length - 1}
        aria-valuenow={activeIdx}
        aria-valuetext={TAGS[activeIdx]}
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            springTo(curRef.current + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            springTo(curRef.current - 1);
          }
        }}
        style={{ touchAction: "none" }}
        className={[
          "relative flex h-16 w-[300px] items-center justify-center overflow-hidden outline-none",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        {TAGS.map((tag, i) => (
          <div
            key={tag}
            ref={(n) => {
              tagRefs.current[i] = n;
            }}
            onClick={() => {
              if (!isDragging) springTo(i);
            }}
            style={{
              position: "absolute",
              left: "50%",
              fontFamily: FONT_STACK,
              willChange: "transform, opacity",
            }}
            className="flex h-9 items-center justify-center rounded-full px-4 text-[11px] font-semibold tracking-widest"
          >
            {tag}
          </div>
        ))}
      </div>

      {/* Center Needle Notch */}
      <div
        style={{
          width: 4.5,
          height: 14,
          borderRadius: 9999,
          backgroundColor: COLORS.obsidian,
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 38 / CONTINUOUS PRECISION RATING RULER (0.0 – 10.0)                        */
/* -------------------------------------------------------------------------- */

const RT_STEPS = 50; // 0.0 to 10.0 in 0.2 increments
const RT_PITCH = 5.8;
const RT_W = RT_STEPS * RT_PITCH; // 290px

export function PrecisionRatingRuler() {
  const [score, setScore] = useState(8.6);
  const [isDragging, setIsDragging] = useState(false);

  const mvScore = useMotionValue(8.6);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(8.6);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();
  const { curveOverlay } = useTactileLab();

  const sync = useCallback((s: number) => {
    const c = clamp(s, 0, 10);
    const x = (c / 10) * RT_W;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }
    for (let i = 0; i <= 25; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tx = (i / 25) * RT_W;
      const f = gaussianFactor(Math.abs(tx - x), 32);
      const h = 12 + 32 * f;
      el.style.transform = `scaleY(${(h / 44).toFixed(3)})`;
      el.style.backgroundColor =
        tx <= x + 2 ? tokens.tickActive : mixTickRgb(f * 0.4, "mid", tokens);
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(mvScore.get());
  }, [mvScore, sync]);

  useEffect(() => {
    return mvScore.on("change", (latest) => {
      sync(latest);
      const stepped = Math.round(clamp(latest, 0, 10) * 5) / 5; // 0.2 steps
      if (Math.abs(stepped - curRef.current) > 0.01) {
        curRef.current = stepped;
        setScore(stepped);
        playClickRef.current(0.7);
      }
    });
  }, [mvScore, sync]);

  const ptrId = useRef(-1);
  const scoreFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 8.6;
    const local = getLocalCoords(el, cx, 0);
    return clamp((local.x / local.width) * 10, 0, 10);
  };

  // Morph geometric mouth curve smoothly from frown (-4) to neutral (0) to smile (+6)
  const moodOffset = (score / 10) * 10 - 4;
  const mouthPath = `M 6 12 Q 11 ${(12 + moodOffset).toFixed(1)} 16 12`;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Continuous precision rating ruler"
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={score}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        mvScore.set(scoreFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        mvScore.set(scoreFromX(e.clientX));
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        const snapped = Math.round(mvScore.get() * 5) / 5;
        animRef.current = animate(mvScore, snapped, DETENT_SPRING);
      }}
      onPointerCancel={(e) => {
        if (ptrId.current === e.pointerId) {
          ptrId.current = -1;
          setIsDragging(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          animate(mvScore, clamp(curRef.current + 0.2, 0, 10), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvScore, clamp(curRef.current - 0.2, 0, 10), DETENT_SPRING);
        }
      }}
      style={{ width: RT_W, height: 114, touchAction: "none" }}
      className={[
        "relative select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 flex items-end justify-between"
        style={{ top: 52, height: 44 }}
      >
        {curveOverlay && (
          <svg
            viewBox={`0 0 ${RT_W} 44`}
            className="pointer-events-none absolute inset-0 z-30 overflow-visible"
          >
            <path
              d={Array.from({ length: 48 }, (_, i) => {
                const x = (i / 47) * RT_W;
                const cx = (score / 10) * RT_W;
                const h = 12 + 32 * gaussianFactor(Math.abs(x - cx), 32);
                return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${(44 - h).toFixed(1)}`;
              }).join(" ")}
              fill="none"
              stroke={COLORS.obsidian}
              strokeWidth="1.5"
              strokeDasharray="3 3"
              opacity="0.55"
            />
          </svg>
        )}
        {Array.from({ length: 26 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: 4.5,
              height: 44,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
            }}
          />
        ))}
      </div>

      <div
        ref={headRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-center"
        style={{ filter: UNIFIED_SHADOW, willChange: "transform" }}
      >
        <div
          className="flex h-[36px] items-center gap-1.5 rounded-full px-3.5"
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 22 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="7.5" cy="7" r="1" fill="currentColor" stroke="none" />
            <circle cx="14.5" cy="7" r="1" fill="currentColor" stroke="none" />
            <path d={mouthPath} />
          </svg>
          <OdometerValue
            value={score.toFixed(1)}
            fontSize={14}
            slotHeight={20}
            charWidth="8.6px"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 5,
            height: 70,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}
