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
  FONT_STACK,
  UNIFIED_SHADOW,
  applyRubberBand,
  clamp,
  gaussianFactor,
  getLocalCoords,
  invertRubberBand,
  mixTickRgb,
  useInertialDrag,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

/* -------------------------------------------------------------------------- */
/* 17 / HYBRID CHRONOGRAPH STOPWATCH                                          */
/* -------------------------------------------------------------------------- */

const CHRONO_SIZE = 200;
const CHRONO_CENTER = CHRONO_SIZE / 2;
const CHRONO_TICKS = 60;
const CHRONO_INNER_R = 68;
const CHRONO_MAX_LEN = 22;

function fmtChrono(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 100;
  return `${String(min).padStart(2, "0")}:${String(sec).padStart(
    2,
    "0"
  )}.${tenths}`;
}

export function HybridChronograph() {
  const [running, setRunning] = useState(false);
  const [timeStr, setTimeStr] = useState("00:00.0");
  const [lapStr, setLapStr] = useState<string | null>(null);

  const elapsedMs = useMotionValue(0);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastTextRef = useRef("00:00.0");
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const sync = useCallback((ms: number) => {
    const secFrac = (ms / 1000) % 60;
    const angle = secFrac * 6; // 360 / 60
    if (needleRef.current) {
      needleRef.current.style.transform = `rotate(${angle.toFixed(
        2
      )}deg) translate3d(0, -48px, 0)`;
    }
    for (let i = 0; i < CHRONO_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tickAngle = i * 6;
      let dDeg = Math.abs(tickAngle - angle);
      if (dDeg > 180) dDeg = 360 - dDeg;
      const f = gaussianFactor(dDeg, 18);
      const isFive = i % 5 === 0;
      const baseLen = isFive ? 11 : 7;
      const len = baseLen + (CHRONO_MAX_LEN - baseLen) * f;
      el.style.transform = `rotate(${tickAngle}deg) translate3d(0, -${CHRONO_INNER_R}px, 0) scaleY(${(
        len / CHRONO_MAX_LEN
      ).toFixed(3)})`;
      el.style.backgroundColor = mixTickRgb(
        isFive ? Math.max(0.3, f) : f * 0.9,
        "obsidian",
        tokens
      );
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(elapsedMs.get());
  }, [elapsedMs, sync]);

  useEffect(() => {
    return elapsedMs.on("change", (ms) => {
      sync(ms);
      const txt = fmtChrono(ms);
      if (txt !== lastTextRef.current) {
        const prevSec = lastTextRef.current.slice(0, 5);
        const nextSec = txt.slice(0, 5);
        if (nextSec !== prevSec) playClickRef.current(0.55);
        lastTextRef.current = txt;
        setTimeStr(txt);
      }
    });
  }, [elapsedMs, sync]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      elapsedMs.set(elapsedMs.get() + dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [elapsedMs, running]);

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <div
        style={{ width: CHRONO_SIZE, height: CHRONO_SIZE }}
        className="relative flex items-center justify-center"
      >
        {Array.from({ length: CHRONO_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              position: "absolute",
              left: CHRONO_CENTER,
              top: CHRONO_CENTER - CHRONO_MAX_LEN,
              marginLeft: -2,
              width: 4,
              height: CHRONO_MAX_LEN,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "50% 100%",
              willChange: "transform",
            }}
          />
        ))}

        {/* 60fps Sweeping Matte-Black Needle */}
        <div
          ref={needleRef}
          style={{
            position: "absolute",
            left: CHRONO_CENTER,
            top: CHRONO_CENTER - 14,
            marginLeft: -2.25,
            width: 4.5,
            height: 14,
            borderRadius: 9999,
            backgroundColor: COLORS.obsidian,
            transformOrigin: "50% 100%",
            filter: UNIFIED_SHADOW,
            zIndex: 15,
          }}
        />

        {/* Central Matte-Black Readout */}
        <div
          style={{
            width: 96,
            height: 44,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="relative z-20 flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={timeStr}
            fontSize={14}
            slotHeight={20}
            charWidth="8.5px"
          />
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            playClick(1);
            setRunning((r) => !r);
          }}
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            fontFamily: FONT_STACK,
            filter: UNIFIED_SHADOW,
          }}
          className="cursor-pointer rounded-full px-4 py-1.5 text-[11px] font-semibold tracking-wider"
        >
          {running ? "PAUSE" : "START"}
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            playClick(0.8);
            setLapStr(fmtChrono(elapsedMs.get()));
          }}
          style={{
            backgroundColor: COLORS.well,
            color: COLORS.inkPrimary,
            boxShadow: COLORS.wellHighlight,
            fontFamily: FONT_STACK,
          }}
          className="cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-semibold tracking-wider"
        >
          LAP
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => {
            playClick(0.8);
            setRunning(false);
            elapsedMs.set(0);
            setLapStr(null);
          }}
          style={{
            backgroundColor: COLORS.well,
            color: COLORS.muted,
            boxShadow: COLORS.wellHighlight,
            fontFamily: FONT_STACK,
          }}
          className="cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-semibold tracking-wider"
        >
          RESET
        </motion.button>
      </div>
      {lapStr && (
        <span
          className="text-[10px] font-semibold tracking-widest tabular-nums"
          style={{ color: COLORS.muted }}
        >
          LAP {lapStr}
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 18 / PERPETUAL DATE RIBBON SCRUBBER                                        */
/* -------------------------------------------------------------------------- */

const BASE_DATE = new Date(2026, 9, 14); // OCT 14
const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

function formatDateDayOffset(offset: number): string {
  const d = new Date(BASE_DATE);
  d.setDate(d.getDate() + offset);
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, "0")}`;
}

export function PerpetualDateRibbon() {
  const [dateStr, setDateStr] = useState("OCT 14");
  const floatDay = useMotionValue(0);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curRef = useRef(0);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: floatDay,
    min: -180,
    max: 180,
    pixelsPerUnit: 13,
    axis: "x",
    invertDirection: true,
  });

  const sync = useCallback((live: number) => {
    const center = Math.round(live);
    for (let slot = -16; slot <= 16; slot++) {
      const idx = center + slot;
      const el = tickRefs.current[slot + 16];
      if (!el) continue;
      if (idx < -180 || idx > 180) {
        el.style.opacity = "0";
        continue;
      }
      const offsetX = (idx - live) * 13;
      const d = Math.abs(offsetX);
      const f = gaussianFactor(d, 76);

      const dt = new Date(BASE_DATE);
      dt.setDate(dt.getDate() + idx);
      const isMonthStart = dt.getDate() === 1;
      const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;

      const minH = isMonthStart ? 18 : isWeekend ? 14 : 11;
      const maxH = isMonthStart ? 50 : isWeekend ? 44 : 40;
      const h = minH + (maxH - minH) * f;
      const op = d >= 152 ? 0 : Math.max(0, 1 - Math.pow(d / 152, 1.6));

      el.style.transform = `translate3d(${offsetX.toFixed(
        2
      )}px, 0, 0) scaleY(${(h / 50).toFixed(4)})`;
      el.style.opacity = op.toFixed(3);
      el.style.backgroundColor = isMonthStart
        ? tokens.tickActive
        : isWeekend
        ? mixTickRgb(0.45 + 0.35 * f, "mid", tokens)
        : tokens.tickIdle;
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(floatDay.get());
  }, [floatDay, sync]);

  useEffect(() => {
    return floatDay.on("change", (latest) => {
      sync(latest);
      const snapped = Math.round(clamp(latest, -180, 180));
      if (snapped !== curRef.current) {
        curRef.current = snapped;
        setDateStr(formatDateDayOffset(snapped));
        playClickRef.current(0.85);
      }
    });
  }, [floatDay, sync]);

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Perpetual date ribbon"
      aria-valuemin={-180}
      aria-valuemax={180}
      aria-valuenow={curRef.current}
      aria-valuetext={dateStr}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerUp}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          springTo(curRef.current + (e.shiftKey ? 7 : 1));
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          springTo(curRef.current - (e.shiftKey ? 7 : 1));
        }
      }}
      style={{ height: 128, touchAction: "none" }}
      className={[
        "relative w-full max-w-[340px] select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0"
        style={{ top: 56, height: 50 }}
      >
        {Array.from({ length: 33 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              position: "absolute",
              left: "50%",
              bottom: 0,
              width: 4.5,
              height: 50,
              marginLeft: -2.25,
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
          className="flex h-[40px] items-center justify-center rounded-full px-4"
          style={{ backgroundColor: COLORS.obsidian, minWidth: 96 }}
        >
          <OdometerValue
            value={dateStr}
            fontSize={15}
            slotHeight={22}
            charWidth="9.5px"
            className="text-[var(--hardware-ink)]"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 5,
            height: 82,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 19 / 24-HOUR RADIAL SLEEP & FOCUS ARC                                      */
/* -------------------------------------------------------------------------- */

const ARC_SIZE = 216;
const ARC_C = ARC_SIZE / 2;
const ARC_R = 76;

function polarToXY(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function fmtMinutes24(m: number): string {
  const norm = ((Math.round(m) % 1440) + 1440) % 1440;
  const hh = Math.floor(norm / 60);
  const mm = norm % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function RadialSleepArc() {
  // Bedtime 23:00 (1380 min), Wake 07:30 (450 min) -> 8h 30m
  const [times, setTimes] = useState({ start: 1380, end: 450 });
  const startMin = useMotionValue(1380);
  const endMin = useMotionValue(450);

  const svgArcRef = useRef<SVGPathElement | null>(null);
  const startKnobRef = useRef<HTMLDivElement | null>(null);
  const endKnobRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const curRef = useRef({ start: 1380, end: 450 });
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const sync = useCallback(() => {
    const s = ((startMin.get() % 1440) + 1440) % 1440;
    const e = ((endMin.get() % 1440) + 1440) % 1440;
    const sDeg = (s / 1440) * 360;
    const eDeg = (e / 1440) * 360;
    const p1 = polarToXY(ARC_C, ARC_C, ARC_R, sDeg);
    const p2 = polarToXY(ARC_C, ARC_C, ARC_R, eDeg);
    const spanDeg = ((eDeg - sDeg) % 360 + 360) % 360;
    const largeArc = spanDeg > 180 ? 1 : 0;

    if (svgArcRef.current) {
      svgArcRef.current.setAttribute(
        "d",
        `M ${p1.x.toFixed(2)} ${p1.y.toFixed(
          2
        )} A ${ARC_R} ${ARC_R} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(
          2
        )}`
      );
    }
    if (startKnobRef.current) {
      startKnobRef.current.style.transform = `translate3d(${p1.x.toFixed(
        2
      )}px, ${p1.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }
    if (endKnobRef.current) {
      endKnobRef.current.style.transform = `translate3d(${p2.x.toFixed(
        2
      )}px, ${p2.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }
  }, [endMin, startMin]);

  useLayoutEffect(() => {
    sync();
  }, [sync]);

  useEffect(() => {
    const onChange = () => {
      sync();
      const s = Math.round(startMin.get() / 15) * 15;
      const e = Math.round(endMin.get() / 15) * 15;
      const sn = ((s % 1440) + 1440) % 1440;
      const en = ((e % 1440) + 1440) % 1440;
      if (sn !== curRef.current.start || en !== curRef.current.end) {
        curRef.current = { start: sn, end: en };
        setTimes({ start: sn, end: en });
        playClickRef.current(0.8);
      }
    };
    const u1 = startMin.on("change", onChange);
    const u2 = endMin.on("change", onChange);
    return () => {
      u1();
      u2();
    };
  }, [endMin, startMin, sync]);

  const dragModeRef = useRef<"start" | "end" | "arc" | null>(null);
  const ptrRef = useRef({ id: -1, prevDeg: 0 });

  const angleFromEvent = (clientX: number, clientY: number) => {
    const el = clockRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, clientX, clientY);
    const dx = local.x - local.width / 2;
    const dy = local.y - local.height / 2;
    return (((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360;
  };

  const startDrag =
    (mode: "start" | "end" | "arc") => (e: React.PointerEvent) => {
      e.stopPropagation();
      clockRef.current?.setPointerCapture(e.pointerId);
      dragModeRef.current = mode;
      ptrRef.current = {
        id: e.pointerId,
        prevDeg: angleFromEvent(e.clientX, e.clientY),
      };
    };

  const durationMin = ((times.end - times.start) % 1440 + 1440) % 1440;
  const durH = Math.floor(durationMin / 60);
  const durM = durationMin % 60;
  const durStr = `${String(durH).padStart(2, "0")}H ${String(durM).padStart(
    2,
    "0"
  )}M`;

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div
        ref={clockRef}
        onPointerMove={(e) => {
          if (!dragModeRef.current || ptrRef.current.id !== e.pointerId) return;
          const deg = angleFromEvent(e.clientX, e.clientY);
          let dDeg = deg - ptrRef.current.prevDeg;
          if (dDeg > 180) dDeg -= 360;
          if (dDeg < -180) dDeg += 360;
          ptrRef.current.prevDeg = deg;
          const dMin = (dDeg / 360) * 1440;

          if (dragModeRef.current === "start") {
            startMin.set(startMin.get() + dMin);
          } else if (dragModeRef.current === "end") {
            endMin.set(endMin.get() + dMin);
          } else {
            startMin.set(startMin.get() + dMin);
            endMin.set(endMin.get() + dMin);
          }
        }}
        onPointerUp={(e) => {
          if (ptrRef.current.id !== e.pointerId) return;
          dragModeRef.current = null;
          ptrRef.current.id = -1;
          if (clockRef.current?.hasPointerCapture(e.pointerId)) {
            clockRef.current.releasePointerCapture(e.pointerId);
          }
          const sSnap = Math.round(startMin.get() / 15) * 15;
          const eSnap = Math.round(endMin.get() / 15) * 15;
          animate(startMin, sSnap, {
            ...DETENT_SPRING,
            onComplete: () => startMin.set(((sSnap % 1440) + 1440) % 1440),
          });
          animate(endMin, eSnap, {
            ...DETENT_SPRING,
            onComplete: () => endMin.set(((eSnap % 1440) + 1440) % 1440),
          });
        }}
        onPointerCancel={(e) => {
          if (ptrRef.current.id === e.pointerId) {
            dragModeRef.current = null;
            ptrRef.current.id = -1;
          }
        }}
        style={{ width: ARC_SIZE, height: ARC_SIZE, touchAction: "none" }}
        className="relative flex items-center justify-center"
      >
        {/* 48 Radial 30-Min Ticks */}
        {Array.from({ length: 48 }, (_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: ARC_C,
              top: ARC_C - (i % 4 === 0 ? 12 : 8),
              marginLeft: -2,
              width: 4,
              height: i % 4 === 0 ? 12 : 8,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "50% 100%",
              transform: `rotate(${i * 7.5}deg) translate3d(0, -86px, 0)`,
            }}
          />
        ))}

        {/* SVG Active Sleep Arc */}
        <svg
          width={ARC_SIZE}
          height={ARC_SIZE}
          className="absolute inset-0 overflow-visible"
        >
          <circle
            cx={ARC_C}
            cy={ARC_C}
            r={ARC_R}
            fill="none"
            stroke={COLORS.well}
            strokeWidth={7}
          />
          <path
            ref={svgArcRef}
            fill="none"
            stroke={COLORS.obsidian}
            strokeWidth={7}
            strokeLinecap="round"
            onPointerDown={startDrag("arc")}
            className="cursor-grab active:cursor-grabbing"
          />
        </svg>

        {/* Central Duration Odometer */}
        <div
          style={{
            width: 102,
            height: 44,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none relative z-10 flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={durStr}
            fontSize={13}
            slotHeight={18}
            charWidth="7.8px"
          />
        </div>

        {/* Bedtime Handle */}
        <div
          ref={startKnobRef}
          onPointerDown={startDrag("start")}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 22,
            height: 22,
            backgroundColor: COLORS.obsidian,
            filter: UNIFIED_SHADOW,
            touchAction: "none",
          }}
          className="z-20 flex cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
        >
          <div
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: COLORS.hardwareInk }}
          />
        </div>

        {/* Wake Handle */}
        <div
          ref={endKnobRef}
          onPointerDown={startDrag("end")}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 22,
            height: 22,
            backgroundColor: COLORS.obsidian,
            filter: UNIFIED_SHADOW,
            touchAction: "none",
          }}
          className="z-20 flex cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
        >
          <div
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: COLORS.hardwareInk }}
          />
        </div>
      </div>

      <span
        className="text-[11px] font-semibold tracking-wider tabular-nums"
        style={{ color: COLORS.muted }}
      >
        {fmtMinutes24(times.start)} → {fmtMinutes24(times.end)}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 20 / WIND-UP TENSION COUNTDOWN DIAL                                        */
/* -------------------------------------------------------------------------- */

const WIND_SIZE = 200;
const WIND_C = WIND_SIZE / 2;
const WIND_TICKS = 30;

export function WindUpCountdownDial() {
  const [seconds, setSeconds] = useState(0);
  const [counting, setCounting] = useState(false);

  const mvSec = useMotionValue(0); // 0..60
  const dialRef = useRef<HTMLDivElement | null>(null);
  const needleRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(0);
  const { playClick, playConfirm } = useTactileSound();
  const playClickRef = useRef(playClick);
  const playConfirmRef = useRef(playConfirm);
  playClickRef.current = playClick;
  playConfirmRef.current = playConfirm;

  const sync = useCallback((s: number) => {
    const angle = (clamp(s, 0, 60) / 60) * 360;
    if (needleRef.current) {
      needleRef.current.style.transform = `rotate(${angle.toFixed(
        2
      )}deg) translate3d(0, -48px, 0)`;
    }
    for (let i = 0; i < WIND_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tickSec = (i / WIND_TICKS) * 60;
      const active = tickSec <= s && s > 0.2;
      const scaleY = active ? 1 : 0.45;
      el.style.transform = `rotate(${(i / WIND_TICKS) * 360}deg) translate3d(0, -68px, 0) scaleY(${scaleY})`;
      el.style.backgroundColor = active ? COLORS.obsidian : COLORS.tick;
    }
  }, []);

  useLayoutEffect(() => {
    sync(mvSec.get());
  }, [mvSec, sync]);

  useEffect(() => {
    return mvSec.on("change", (latest) => {
      sync(latest);
      const rounded = Math.ceil(clamp(latest, 0, 60));
      if (rounded !== curRef.current) {
        curRef.current = rounded;
        setSeconds(rounded);
        playClickRef.current(0.7);
      }
    });
  }, [mvSec, sync]);

  useEffect(() => {
    if (!counting) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = mvSec.get() - dt;
      if (next <= 0) {
        mvSec.set(0);
        setCounting(false);
        playConfirmRef.current();
        return;
      }
      mvSec.set(next);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [counting, mvSec]);

  const dragRef = useRef({ active: false, pointerId: -1, prevDeg: 0, raw: 0 });

  const degFromEvt = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, clientX, clientY);
    return (
      (Math.atan2(local.x - local.width / 2, -(local.y - local.height / 2)) *
        180) /
      Math.PI
    );
  };

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div
        ref={dialRef}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          animRef.current?.stop();
          setCounting(false);
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            active: true,
            pointerId: e.pointerId,
            prevDeg: degFromEvt(e.clientX, e.clientY),
            raw: invertRubberBand(mvSec.get(), 0, 60),
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active || d.pointerId !== e.pointerId) return;
          const deg = degFromEvt(e.clientX, e.clientY);
          let dDeg = deg - d.prevDeg;
          if (dDeg > 180) dDeg -= 360;
          if (dDeg < -180) dDeg += 360;
          d.prevDeg = deg;
          d.raw += (dDeg / 360) * 60;
          mvSec.set(applyRubberBand(d.raw, 0, 60, 0.25));
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d.active || d.pointerId !== e.pointerId) return;
          d.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          const target = Math.round(clamp(mvSec.get(), 0, 60));
          if (target > 0) {
            animRef.current = animate(mvSec, target, {
              ...DETENT_SPRING,
              onComplete: () => setCounting(true),
            });
          } else {
            animRef.current = animate(mvSec, 0, DETENT_SPRING);
          }
        }}
        onPointerCancel={(e) => {
          const d = dragRef.current;
          if (d.active && d.pointerId === e.pointerId) d.active = false;
        }}
        style={{ width: WIND_SIZE, height: WIND_SIZE, touchAction: "none" }}
        className="relative flex cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
      >
        {Array.from({ length: WIND_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              position: "absolute",
              left: WIND_C,
              top: WIND_C - 22,
              marginLeft: -2.25,
              width: 4.5,
              height: 22,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "50% 100%",
              willChange: "transform",
            }}
          />
        ))}

        <div
          ref={needleRef}
          style={{
            position: "absolute",
            left: WIND_C,
            top: WIND_C - 14,
            marginLeft: -2.25,
            width: 4.5,
            height: 14,
            borderRadius: 9999,
            backgroundColor: COLORS.obsidian,
            transformOrigin: "50% 100%",
            filter: UNIFIED_SHADOW,
          }}
        />

        <div
          style={{
            width: 82,
            height: 82,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none relative z-10 flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={`${String(seconds).padStart(2, "0")}s`}
            fontSize={18}
            slotHeight={24}
            charWidth="10.5px"
          />
        </div>
      </div>

      <span
        className="text-[10px] font-semibold tracking-widest"
        style={{ color: COLORS.muted }}
      >
        {counting ? "COUNTING DOWN" : "WIND CLOCKWISE"}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 21 / WORLD MERIDIAN TIME SCRUBBER                                          */
/* -------------------------------------------------------------------------- */

const CITIES = [
  { code: "NYC", offsetHours: -5 },
  { code: "LON", offsetHours: 0 },
  { code: "BLR", offsetHours: 5.5 },
  { code: "TYO", offsetHours: 9 },
];

export function WorldMeridianScrubber() {
  // Base UTC hours 0..23.75 in 15-min steps (0..95)
  const [step, setStep] = useState(56); // 14:00 UTC -> BLR 19:30, TYO 23:00, NYC 09:00
  const [cityIdx, setCityIdx] = useState(2); // BLR default
  const mvStep = useMotionValue(56);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curRef = useRef(56);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: mvStep,
    min: 0,
    max: 95,
    pixelsPerUnit: 12,
    axis: "x",
    invertDirection: true,
  });

  const sync = useCallback(
    (live: number) => {
      const center = Math.round(live);
      const cityOffsetMin = CITIES[cityIdx].offsetHours * 60;
      for (let slot = -15; slot <= 15; slot++) {
        const idx = center + slot;
        const el = tickRefs.current[slot + 15];
        if (!el) continue;
        if (idx < 0 || idx > 95) {
          el.style.opacity = "0";
          continue;
        }
        const offsetX = (idx - live) * 12;
        const d = Math.abs(offsetX);
        const f = gaussianFactor(d, 72);
        const h = 12 + 34 * f;
        const localHour = (((idx * 15 + cityOffsetMin) / 60) % 24 + 24) % 24;
        const isNight = localHour < 6 || localHour >= 19;

        el.style.transform = `translate3d(${offsetX.toFixed(
          2
        )}px, 0, 0) scaleY(${(h / 46).toFixed(3)})`;
        el.style.opacity = Math.max(0, 1 - Math.pow(d / 148, 1.6)).toFixed(3);
        el.style.backgroundColor = isNight
          ? mixTickRgb(0.65 + 0.35 * f, "obsidian", tokens)
          : mixTickRgb(f * 0.25, "mid", tokens);
      }
    },
    [cityIdx, tokens]
  );

  useLayoutEffect(() => {
    sync(mvStep.get());
  }, [mvStep, sync]);

  useEffect(() => {
    return mvStep.on("change", (latest) => {
      sync(latest);
      const snapped = Math.round(clamp(latest, 0, 95));
      if (snapped !== curRef.current) {
        curRef.current = snapped;
        setStep(snapped);
        playClickRef.current(0.75);
      }
    });
  }, [mvStep, sync]);

  const activeCity = CITIES[cityIdx];
  const localTotalMin =
    (((step * 15 + activeCity.offsetHours * 60) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(localTotalMin / 60)).padStart(2, "0");
  const mm = String(Math.floor(localTotalMin % 60)).padStart(2, "0");

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* City Selector Chips */}
      <div
        className="flex items-center gap-1 rounded-full p-1"
        style={{ backgroundColor: COLORS.well, boxShadow: COLORS.wellHighlight }}
      >
        {CITIES.map((c, i) => (
          <button
            key={c.code}
            type="button"
            onClick={() => {
              playClick(0.9);
              setCityIdx(i);
            }}
            style={{
              backgroundColor: i === cityIdx ? COLORS.obsidian : "transparent",
              color: i === cityIdx ? COLORS.white : COLORS.muted,
              fontFamily: FONT_STACK,
            }}
            className="cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wider transition-colors"
          >
            {c.code}
          </button>
        ))}
      </div>

      {/* Meridian Tick Track */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="World meridian time scrubber"
        aria-valuemin={0}
        aria-valuemax={95}
        aria-valuenow={step}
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
        style={{ height: 112, touchAction: "none" }}
        className={[
          "relative w-[300px] outline-none",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0"
          style={{ top: 48, height: 46 }}
        >
          {Array.from({ length: 31 }, (_, i) => (
            <div
              key={i}
              ref={(n) => {
                tickRefs.current[i] = n;
              }}
              style={{
                position: "absolute",
                left: "50%",
                bottom: 0,
                width: 4.5,
                height: 46,
                marginLeft: -2.25,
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
            className="flex h-[36px] items-center justify-center rounded-full px-4"
            style={{ backgroundColor: COLORS.obsidian, minWidth: 108 }}
          >
            <OdometerValue
              value={`${activeCity.code} ${hh}:${mm}`}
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
              height: 70,
              marginTop: -2,
              backgroundColor: COLORS.obsidian,
            }}
          />
        </div>
      </div>
    </div>
  );
}
