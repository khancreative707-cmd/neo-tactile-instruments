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
  PRESS_SPRING,
  UNIFIED_SHADOW,
  applyRubberBand,
  clamp,
  gaussianFactor,
  getLocalCoords,
  invertRubberBand,
  lerp,
  mixTickRgb,
  useInertialDrag,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

/* -------------------------------------------------------------------------- */
/* 11 / 2D GRAVITY FIELD PAD (XY Coordinate Puck)                             */
/* -------------------------------------------------------------------------- */

const PAD_SIZE = 216;
const PAD_GRID = 9;
const PAD_CELL = PAD_SIZE / PAD_GRID;

export function GravityFieldPad() {
  const [coords, setCoords] = useState({ x: 42, y: 78 });
  const [isDragging, setIsDragging] = useState(false);

  const mvX = useMotionValue(42);
  const mvY = useMotionValue(78);
  const padRef = useRef<HTMLDivElement | null>(null);
  const puckRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animX = useRef<AnimationPlaybackControls | null>(null);
  const animY = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef({ x: 42, y: 78 });

  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const syncField = useCallback(() => {
    const x = mvX.get();
    const y = mvY.get();
    const px = 26 + (x / 100) * (PAD_SIZE - 52);
    const py = 22 + ((100 - y) / 100) * (PAD_SIZE - 44);

    if (puckRef.current) {
      puckRef.current.style.transform = `translate3d(${px.toFixed(
        2
      )}px, ${py.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }

    for (let row = 0; row < PAD_GRID; row++) {
      for (let col = 0; col < PAD_GRID; col++) {
        const idx = row * PAD_GRID + col;
        const el = tickRefs.current[idx];
        if (!el) continue;
        const tx = (col + 0.5) * PAD_CELL;
        const ty = (row + 0.5) * PAD_CELL;
        const d = Math.hypot(tx - px, ty - py);
        const f = gaussianFactor(d, 44);
        const scaleY = 0.36 + 0.85 * f;
        el.style.transform = `scaleY(${scaleY.toFixed(3)})`;
        el.style.backgroundColor = mixTickRgb(f * 0.82, "obsidian", tokens);
        el.style.opacity = (0.45 + 0.55 * f).toFixed(3);
      }
    }
  }, [mvX, mvY, tokens]);

  useLayoutEffect(() => {
    syncField();
  }, [syncField]);

  useEffect(() => {
    const onChange = () => {
      syncField();
      const nx = Math.round(clamp(mvX.get(), 0, 100));
      const ny = Math.round(clamp(mvY.get(), 0, 100));
      if (nx !== curRef.current.x || ny !== curRef.current.y) {
        if (
          Math.abs(nx - curRef.current.x) >= 2 ||
          Math.abs(ny - curRef.current.y) >= 2
        ) {
          playClickRef.current(0.6);
        }
        curRef.current = { x: nx, y: ny };
        setCoords({ x: nx, y: ny });
      }
    };
    const u1 = mvX.on("change", onChange);
    const u2 = mvY.on("change", onChange);
    return () => {
      u1();
      u2();
    };
  }, [mvX, mvY, syncField]);

  const dragRef = useRef({
    active: false,
    pointerId: -1,
    samples: [] as { t: number; x: number; y: number }[],
  });

  const coordsFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return curRef.current;
    const local = getLocalCoords(el, clientX, clientY);
    const rawX = ((local.x - 26) / (PAD_SIZE - 52)) * 100;
    const rawY = (1 - (local.y - 22) / (PAD_SIZE - 44)) * 100;
    return {
      x: applyRubberBand(rawX, 0, 100, 0.25),
      y: applyRubberBand(rawY, 0, 100, 0.25),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    animX.current?.stop();
    animY.current?.stop();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = coordsFromPointer(e.clientX, e.clientY);
    mvX.set(pt.x);
    mvY.set(pt.y);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      samples: [{ t: performance.now(), x: pt.x, y: pt.y }],
    };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const pt = coordsFromPointer(e.clientX, e.clientY);
    mvX.set(pt.x);
    mvY.set(pt.y);
    const now = performance.now();
    d.samples.push({ t: now, x: pt.x, y: pt.y });
    while (d.samples.length > 2 && now - d.samples[0].t > 95) {
      d.samples.shift();
    }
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

    const now = performance.now();
    const last = d.samples[d.samples.length - 1];
    let vx = 0;
    let vy = 0;
    if (last && now - last.t <= 80 && d.samples.length >= 2) {
      const first = d.samples[0];
      const dt = (last.t - first.t) / 1000;
      if (dt > 0.004) {
        vx = clamp((last.x - first.x) / dt, -260, 260);
        vy = clamp((last.y - first.y) / dt, -260, 260);
      }
    }

    const tx = Math.round(clamp(mvX.get() + vx * 0.14, 0, 100));
    const ty = Math.round(clamp(mvY.get() + vy * 0.14, 0, 100));
    animX.current = animate(mvX, tx, { ...DETENT_SPRING, velocity: vx });
    animY.current = animate(mvY, ty, { ...DETENT_SPRING, velocity: vy });
  };

  return (
    <div
      ref={padRef}
      role="group"
      aria-label="2D Gravity Field Pad"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        width: PAD_SIZE,
        height: PAD_SIZE,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative overflow-hidden rounded-[28px] select-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* 9x9 Matrix of Vertical Capsule Ticks */}
      <div className="pointer-events-none grid h-full w-full grid-cols-9 place-items-center">
        {Array.from({ length: PAD_GRID * PAD_GRID }, (_, i) => (
          <div
            key={i}
            ref={(node) => {
              tickRefs.current[i] = node;
            }}
            style={{
              width: 4.5,
              height: 16,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>

      {/* Floating Matte-Obsidian XY Puck */}
      <div
        ref={puckRef}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          zIndex: 20,
          filter: UNIFIED_SHADOW,
          willChange: "transform",
        }}
        className="pointer-events-none"
      >
        <motion.div
          animate={{ scale: isDragging ? 0.95 : 1 }}
          transition={PRESS_SPRING}
          style={{ backgroundColor: COLORS.obsidian, color: COLORS.hardwareInk }}
          className="flex h-[34px] items-center gap-1.5 rounded-full px-3"
        >
          <span className="text-[10px] font-semibold tracking-wider opacity-55">
            X
          </span>
          <OdometerValue
            value={String(coords.x).padStart(2, "0")}
            fontSize={12}
            slotHeight={16}
            charWidth="7.5px"
          />
          <span className="text-[10px] font-semibold tracking-wider opacity-55 ml-0.5">
            Y
          </span>
          <OdometerValue
            value={String(coords.y).padStart(2, "0")}
            fontSize={12}
            slotHeight={16}
            charWidth="7.5px"
          />
        </motion.div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 12 / ELASTIC BEZIER CURVE SCULPTOR                                         */
/* -------------------------------------------------------------------------- */

const BZ_W = 204;
const BZ_H = 128;
const BZ_PAD = 18;
const BZ_INNER_W = BZ_W - BZ_PAD * 2;
const BZ_INNER_H = BZ_H - BZ_PAD * 2;
const RAIL_TICKS = 15;

function evalCubicBezier(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

export function BezierCurveSculptor() {
  const [pts, setPts] = useState({ x1: 0.22, y1: 0.95, x2: 0.36, y2: 1.0 });
  const [draggingHandle, setDraggingHandle] = useState<1 | 2 | null>(null);
  const [launching, setLaunching] = useState(false);

  const svgPathRef = useRef<SVGPathElement | null>(null);
  const stem1Ref = useRef<SVGLineElement | null>(null);
  const stem2Ref = useRef<SVGLineElement | null>(null);
  const h1Ref = useRef<HTMLDivElement | null>(null);
  const h2Ref = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLDivElement | null>(null);
  const railTickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ptsRef = useRef(pts);
  const rafRef = useRef<number | null>(null);
  const { playClick } = useTactileSound();
  const { tokens } = useThemeTokens();

  const syncCurve = useCallback((p: typeof pts) => {
    const sx = BZ_PAD;
    const sy = BZ_PAD + BZ_INNER_H;
    const ex = BZ_PAD + BZ_INNER_W;
    const ey = BZ_PAD;

    const c1x = BZ_PAD + p.x1 * BZ_INNER_W;
    const c1y = BZ_PAD + (1 - p.y1) * BZ_INNER_H;
    const c2x = BZ_PAD + p.x2 * BZ_INNER_W;
    const c2y = BZ_PAD + (1 - p.y2) * BZ_INNER_H;

    if (svgPathRef.current) {
      svgPathRef.current.setAttribute(
        "d",
        `M ${sx} ${sy} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(
          1
        )} ${c2y.toFixed(1)}, ${ex} ${ey}`
      );
    }
    if (stem1Ref.current) {
      stem1Ref.current.setAttribute("x1", String(sx));
      stem1Ref.current.setAttribute("y1", String(sy));
      stem1Ref.current.setAttribute("x2", c1x.toFixed(1));
      stem1Ref.current.setAttribute("y2", c1y.toFixed(1));
    }
    if (stem2Ref.current) {
      stem2Ref.current.setAttribute("x1", String(ex));
      stem2Ref.current.setAttribute("y1", String(ey));
      stem2Ref.current.setAttribute("x2", c2x.toFixed(1));
      stem2Ref.current.setAttribute("y2", c2y.toFixed(1));
    }
    if (h1Ref.current) {
      h1Ref.current.style.transform = `translate3d(${c1x.toFixed(
        1
      )}px, ${c1y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    if (h2Ref.current) {
      h2Ref.current.style.transform = `translate3d(${c2x.toFixed(
        1
      )}px, ${c2y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }, []);

  useLayoutEffect(() => {
    syncCurve(ptsRef.current);
  }, [syncCurve]);

  const activeHandleRef = useRef<1 | 2 | null>(null);
  const pointerIdRef = useRef(-1);

  const updateHandleFromPointer = (clientX: number, clientY: number) => {
    const el = boxRef.current;
    if (!el || !activeHandleRef.current) return;
    const local = getLocalCoords(el, clientX, clientY);
    const nx = clamp((local.x - BZ_PAD) / BZ_INNER_W, 0, 1);
    const ny = clamp(1 - (local.y - BZ_PAD) / BZ_INNER_H, -0.2, 1.2);
    const rX = Math.round(nx * 100) / 100;
    const rY = Math.round(ny * 100) / 100;
    const next =
      activeHandleRef.current === 1
        ? { ...ptsRef.current, x1: rX, y1: rY }
        : { ...ptsRef.current, x2: rX, y2: rY };
    if (
      next.x1 !== ptsRef.current.x1 ||
      next.y1 !== ptsRef.current.y1 ||
      next.x2 !== ptsRef.current.x2 ||
      next.y2 !== ptsRef.current.y2
    ) {
      ptsRef.current = next;
      syncCurve(next);
      setPts(next);
    }
  };

  const launchTestCapsule = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setLaunching(true);
    playClick(1);
    const start = performance.now();
    const duration = 760;
    const { x1, y1, x2, y2 } = ptsRef.current;

    const frame = (now: number) => {
      const rawT = clamp((now - start) / duration, 0, 1);
      // Sample parametric curve by finding t where x(t) ~ rawT
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        if (evalCubicBezier(mid, x1, x2) < rawT) lo = mid;
        else hi = mid;
      }
      const eased = evalCubicBezier((lo + hi) / 2, y1, y2);
      const px = eased * 180;

      if (launcherRef.current) {
        launcherRef.current.style.transform = `translate3d(${px.toFixed(
          2
        )}px, 0, 0)`;
      }

      for (let i = 0; i < RAIL_TICKS; i++) {
        const el = railTickRefs.current[i];
        if (!el) continue;
        const tx = (i / (RAIL_TICKS - 1)) * 180;
        const f = gaussianFactor(Math.abs(tx - px), 22);
        el.style.transform = `scaleY(${(0.45 + 0.75 * f).toFixed(3)})`;
        el.style.backgroundColor = mixTickRgb(f * 0.8, "obsidian", tokens);
      }

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        setLaunching(false);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const fmt = (n: number) => n.toFixed(2);
  const easingStr = `${fmt(pts.x1)}, ${fmt(pts.y1)}, ${fmt(pts.x2)}, ${fmt(
    pts.y2
  )}`;

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Bezier Graph Surface */}
      <div
        ref={boxRef}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateHandleFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            pointerIdRef.current = -1;
            activeHandleRef.current = null;
            setDraggingHandle(null);
            playClick(0.9);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            pointerIdRef.current = -1;
            activeHandleRef.current = null;
            setDraggingHandle(null);
          }
        }}
        style={{
          width: BZ_W,
          height: BZ_H,
          backgroundColor: COLORS.well,
          boxShadow: COLORS.wellHighlight,
          touchAction: "none",
        }}
        className="relative rounded-[22px]"
      >
        {/* Subtle Dot Matrix */}
        <div className="pointer-events-none absolute inset-[18px] grid grid-cols-5 grid-rows-4 place-items-center opacity-50">
          {Array.from({ length: 20 }, (_, i) => (
            <div
              key={i}
              style={{
                width: 3.5,
                height: 3.5,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
              }}
            />
          ))}
        </div>

        <svg
          width={BZ_W}
          height={BZ_H}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <line
            ref={stem1Ref}
            stroke={COLORS.tickMid}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
          />
          <line
            ref={stem2Ref}
            stroke={COLORS.tickMid}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
          />
          <path
            ref={svgPathRef}
            fill="none"
            stroke={COLORS.obsidian}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </svg>

        {/* Draggable Handle 1 */}
        <div
          ref={h1Ref}
          onPointerDown={(e) => {
            e.stopPropagation();
            boxRef.current?.setPointerCapture(e.pointerId);
            pointerIdRef.current = e.pointerId;
            activeHandleRef.current = 1;
            setDraggingHandle(1);
          }}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 22,
            height: 22,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
            touchAction: "none",
          }}
          className={[
            "flex items-center justify-center rounded-full text-[9px] font-semibold",
            draggingHandle === 1 ? "cursor-grabbing scale-95" : "cursor-grab",
          ].join(" ")}
        >
          1
        </div>

        {/* Draggable Handle 2 */}
        <div
          ref={h2Ref}
          onPointerDown={(e) => {
            e.stopPropagation();
            boxRef.current?.setPointerCapture(e.pointerId);
            pointerIdRef.current = e.pointerId;
            activeHandleRef.current = 2;
            setDraggingHandle(2);
          }}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 22,
            height: 22,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
            touchAction: "none",
          }}
          className={[
            "flex items-center justify-center rounded-full text-[9px] font-semibold",
            draggingHandle === 2 ? "cursor-grabbing scale-95" : "cursor-grab",
          ].join(" ")}
        >
          2
        </div>
      </div>

      {/* Live Easing Readout + Launch Rail */}
      <div className="flex w-[224px] items-center justify-between gap-2">
        <div className="relative flex h-6 w-[180px] items-center justify-between">
          {Array.from({ length: RAIL_TICKS }, (_, i) => (
            <div
              key={i}
              ref={(node) => {
                railTickRefs.current[i] = node;
              }}
              style={{
                width: 4,
                height: 14,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                transformOrigin: "center center",
              }}
            />
          ))}
          <div
            ref={launcherRef}
            style={{
              position: "absolute",
              left: -10,
              width: 20,
              height: 12,
              borderRadius: 9999,
              backgroundColor: COLORS.obsidian,
              filter: UNIFIED_SHADOW,
            }}
          />
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={launchTestCapsule}
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            fontFamily: FONT_STACK,
          }}
          className="cursor-pointer rounded-full px-3 py-1 text-[10px] font-semibold tracking-wider"
        >
          {launching ? "RUN" : "TEST"}
        </motion.button>
      </div>

      <OdometerValue
        value={easingStr}
        fontSize={11}
        slotHeight={16}
        charWidth="6.8px"
        className="text-[var(--ink-muted)]"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 13 / WRAP-AROUND COMPASS AZIMUTH TAPE                                      */
/* -------------------------------------------------------------------------- */

const COMPASS_PITCH = 13;
const DEG_PER_TICK = 5;
const COMPASS_RADIUS = 16;
const COMPASS_SLOTS = COMPASS_RADIUS * 2 + 1;

function cardinalPrefix(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

export function CompassAzimuthTape() {
  const [heading, setHeading] = useState(42);
  const floatTick = useMotionValue(42 / DEG_PER_TICK);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const curRef = useRef(42);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  // Infinite unwrapped drag (min/max +/- 100000 ticks)
  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: floatTick,
    min: -100000,
    max: 100000,
    pixelsPerUnit: COMPASS_PITCH,
    axis: "x",
    invertDirection: true,
    snapStep: 1 / DEG_PER_TICK, // snap to exact 1-degree detents!
  });

  const syncTicks = useCallback((liveTick: number) => {
    const center = Math.round(liveTick);
    for (let slot = -COMPASS_RADIUS; slot <= COMPASS_RADIUS; slot++) {
      const idx = center + slot;
      const el = tickRefs.current[slot + COMPASS_RADIUS];
      const lbl = labelRefs.current[slot + COMPASS_RADIUS];
      if (!el || !lbl) continue;

      const offsetX = (idx - liveTick) * COMPASS_PITCH;
      const d = Math.abs(offsetX);
      const factor = gaussianFactor(d, 74);
      const deg = (((idx * DEG_PER_TICK) % 360) + 360) % 360;
      const isCardinal = deg % 90 === 0;
      const isMajor = deg % 45 === 0;

      const baseMin = isCardinal ? 16 : isMajor ? 13 : 10;
      const baseMax = isCardinal ? 48 : isMajor ? 40 : 34;
      const h = baseMin + (baseMax - baseMin) * factor;
      const opacity = d >= 152 ? 0 : Math.max(0, 1 - Math.pow(d / 152, 1.6));

      el.style.transform = `translate3d(${offsetX.toFixed(
        2
      )}px, 0, 0) scaleY(${(h / 48).toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.backgroundColor = isCardinal
        ? tokens.tickActive
        : mixTickRgb(factor * 0.4, "mid", tokens);

      if (isCardinal) {
        const card = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : "W";
        lbl.textContent = card;
        lbl.style.transform = `translate3d(${offsetX.toFixed(2)}px, 0, 0)`;
        lbl.style.opacity = opacity.toFixed(3);
      } else {
        lbl.style.opacity = "0";
      }
    }
  }, [tokens]);

  useLayoutEffect(() => {
    syncTicks(floatTick.get());
  }, [floatTick, syncTicks]);

  useEffect(() => {
    return floatTick.on("change", (latest) => {
      syncTicks(latest);
      const rawDeg = Math.round(latest * DEG_PER_TICK);
      const wrapped = ((rawDeg % 360) + 360) % 360;
      if (wrapped !== curRef.current) {
        curRef.current = wrapped;
        setHeading(wrapped);
        if (wrapped % 5 === 0) playClickRef.current(0.8);
      }
    });
  }, [floatTick, syncTicks]);

  const readout = `${cardinalPrefix(heading)} ${String(heading).padStart(
    3,
    "0"
  )}°`;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Compass azimuth tape"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={heading}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          springTo(floatTick.get() + (e.shiftKey ? 3 : 1));
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          springTo(floatTick.get() - (e.shiftKey ? 3 : 1));
        }
      }}
      style={{
        height: 124,
        touchAction: "none",
        userSelect: "none",
      }}
      className={[
        "relative w-full max-w-[340px] outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Ticks & Cardinal Labels */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0"
        style={{ top: 52, height: 48 }}
      >
        {Array.from({ length: COMPASS_SLOTS }, (_, i) => (
          <React.Fragment key={i}>
            <div
              ref={(n) => {
                tickRefs.current[i] = n;
              }}
              style={{
                position: "absolute",
                left: "50%",
                bottom: 0,
                width: 4.5,
                height: 48,
                marginLeft: -2.25,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                transformOrigin: "bottom center",
                willChange: "transform, opacity",
              }}
            />
            <span
              ref={(n) => {
                labelRefs.current[i] = n;
              }}
              style={{
                position: "absolute",
                left: "50%",
                bottom: -18,
                width: 16,
                marginLeft: -8,
                textAlign: "center",
                fontSize: 9,
                fontWeight: 700,
                color: COLORS.obsidian,
                fontFamily: FONT_STACK,
              }}
            />
          </React.Fragment>
        ))}
      </div>

      {/* Fixed Center Azimuth Pill + Needle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center"
        style={{ filter: UNIFIED_SHADOW }}
      >
        <div
          className="flex h-[38px] items-center justify-center rounded-full px-4"
          style={{ backgroundColor: COLORS.obsidian, minWidth: 94 }}
        >
          <OdometerValue
            value={readout}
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
            height: 76,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 14 / DUAL-BARREL CAMERA LENS RING                                          */
/* -------------------------------------------------------------------------- */

const FOCAL_STOPS = [14, 18, 24, 28, 35, 50, 70, 85, 105, 135, 200];
const APERTURE_STOPS = [1.4, 1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];

function MiniLensTrack({
  stops,
  defaultIdx,
  formatLabel,
  onIdxChange,
}: {
  stops: number[];
  defaultIdx: number;
  formatLabel: (v: number) => string;
  onIdxChange: (idx: number) => void;
}) {
  const [idx, setIdx] = useState(defaultIdx);
  const mv = useMotionValue(defaultIdx);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curRef = useRef(defaultIdx);
  const onIdxChangeRef = useRef(onIdxChange);
  onIdxChangeRef.current = onIdxChange;
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: mv,
    min: 0,
    max: stops.length - 1,
    pixelsPerUnit: 22,
    axis: "x",
    invertDirection: true,
  });

  const sync = useCallback(
    (live: number) => {
      for (let i = 0; i < stops.length; i++) {
        const el = tickRefs.current[i];
        if (!el) continue;
        const offsetX = (i - live) * 20;
        const d = Math.abs(offsetX);
        const f = gaussianFactor(d, 56);
        el.style.transform = `translate3d(${offsetX.toFixed(
          2
        )}px, 0, 0) scaleY(${(0.4 + 0.6 * f).toFixed(3)})`;
        el.style.opacity = Math.max(0, 1 - Math.pow(d / 120, 1.5)).toFixed(3);
      }
    },
    [stops.length]
  );

  useLayoutEffect(() => {
    sync(mv.get());
  }, [mv, sync]);

  useEffect(() => {
    return mv.on("change", (latest) => {
      sync(latest);
      const next = Math.round(clamp(latest, 0, stops.length - 1));
      if (next !== curRef.current) {
        curRef.current = next;
        setIdx(next);
        onIdxChangeRef.current(next);
        playClickRef.current(0.85);
      }
    });
  }, [mv, stops.length, sync]);

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={stops.length - 1}
      aria-valuenow={idx}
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
      style={{ height: 64, touchAction: "none" }}
      className={[
        "relative w-[240px] select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7">
        {stops.map((_, i) => (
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
              height: 28,
              marginLeft: -2.25,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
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
          className="flex h-[30px] items-center justify-center rounded-full px-3.5"
          style={{ backgroundColor: COLORS.obsidian }}
        >
          <OdometerValue
            value={formatLabel(stops[idx])}
            fontSize={13}
            slotHeight={18}
            charWidth="8px"
            className="text-[var(--hardware-ink)]"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 4.5,
            height: 38,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

export function DualBarrelLensRing() {
  const [focalIdx, setFocalIdx] = useState(5); // 50mm
  const [apIdx, setApIdx] = useState(2); // f/2.0

  const focal = FOCAL_STOPS[focalIdx];
  const aperture = APERTURE_STOPS[apIdx];
  // Optical bokeh blur proportional to focal / aperture
  const blurPx = clamp((focal / aperture) * 0.14, 0, 7.5);

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      <MiniLensTrack
        stops={FOCAL_STOPS}
        defaultIdx={5}
        formatLabel={(v) => `${v}mm`}
        onIdxChange={setFocalIdx}
      />

      {/* Depth-of-Field Bokeh Preview Capsule */}
      <div
        className="relative flex h-9 w-[220px] items-center justify-between overflow-hidden rounded-full px-4"
        style={{ backgroundColor: COLORS.well, boxShadow: COLORS.wellHighlight }}
      >
        <div
          className="pointer-events-none flex items-center gap-2 transition-[filter] duration-150"
          style={{ filter: `blur(${blurPx.toFixed(1)}px)` }}
        >
          {[10, 14, 8, 12, 9].map((sz, i) => (
            <div
              key={i}
              style={{
                width: sz,
                height: sz,
                borderRadius: 9999,
                backgroundColor: i === 2 ? COLORS.obsidian : COLORS.tickMid,
                opacity: 0.45 + i * 0.1,
              }}
            />
          ))}
        </div>
        <span
          className="text-[10px] font-semibold tracking-wider tabular-nums"
          style={{ color: COLORS.muted, fontFamily: FONT_STACK }}
        >
          DOF {blurPx.toFixed(1)}PX
        </span>
      </div>

      <MiniLensTrack
        stops={APERTURE_STOPS}
        defaultIdx={2}
        formatLabel={(v) => `f/${v}`}
        onIdxChange={setApIdx}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 15 / VIRTUAL SPIRIT LEVEL (Gyro Horizon Pill)                              */
/* -------------------------------------------------------------------------- */

export function VirtualSpiritLevel() {
  const [angleText, setAngleText] = useState("0.0°");
  const [isLocked, setIsLocked] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [gyroActive, setGyroActive] = useState(false);

  const mvX = useMotionValue(0); // -45 to +45 deg
  const mvY = useMotionValue(0);
  const wellRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const hTicksRef = useRef<(HTMLDivElement | null)[]>([]);
  const vTicksRef = useRef<(HTMLDivElement | null)[]>([]);
  const animX = useRef<AnimationPlaybackControls | null>(null);
  const animY = useRef<AnimationPlaybackControls | null>(null);
  const wasLockedRef = useRef(true);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  useEffect(() => {
    if (!gyroActive) return;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const nx = clamp(e.gamma * 1.4, -62, 62);
      const ny = clamp((e.beta - 35) * 1.4, -62, 62);
      mvX.set(Math.hypot(nx, ny) < 5 ? 0 : nx);
      mvY.set(Math.hypot(nx, ny) < 5 ? 0 : ny);
    };
    window.addEventListener("deviceorientation", onOrientation);
    return () => window.removeEventListener("deviceorientation", onOrientation);
  }, [gyroActive, mvX, mvY]);

  const toggleGyro = async () => {
    if (gyroActive) {
      setGyroActive(false);
      animX.current = animate(mvX, 0, DETENT_SPRING);
      animY.current = animate(mvY, 0, DETENT_SPRING);
      return;
    }
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (devOrient && typeof devOrient.requestPermission === "function") {
      try {
        const res = await devOrient.requestPermission();
        if (res !== "granted") return;
      } catch {
        return;
      }
    }
    playClickRef.current(1);
    setGyroActive(true);
  };

  const sync = useCallback(() => {
    const dx = mvX.get();
    const dy = mvY.get();
    const mag = Math.hypot(dx, dy);
    const locked = mag < 1.8;

    if (bubbleRef.current) {
      bubbleRef.current.style.transform = `translate3d(${dx.toFixed(
        2
      )}px, ${dy.toFixed(2)}px, 0)`;
    }

    for (let i = 0; i < 11; i++) {
      const pos = (i - 5) * 14;
      const hEl = hTicksRef.current[i];
      const vEl = vTicksRef.current[i];
      if (hEl) {
        const f = gaussianFactor(Math.abs(pos - dx), 24);
        hEl.style.transform = `scaleY(${(0.6 + 0.6 * f).toFixed(3)})`;
        hEl.style.backgroundColor = locked && i === 5
          ? tokens.tickActive
          : mixTickRgb(f * 0.75, "obsidian", tokens);
      }
      if (vEl) {
        const f = gaussianFactor(Math.abs(pos - dy), 24);
        vEl.style.transform = `scaleX(${(0.6 + 0.6 * f).toFixed(3)})`;
        vEl.style.backgroundColor = locked && i === 5
          ? tokens.tickActive
          : mixTickRgb(f * 0.75, "obsidian", tokens);
      }
    }

    if (locked !== wasLockedRef.current) {
      wasLockedRef.current = locked;
      setIsLocked(locked);
      if (locked) playClickRef.current(1.1);
    }

    const deg = clamp(mag * 0.45, 0, 45);
    setAngleText(`${deg.toFixed(1)}°`);
  }, [mvX, mvY, tokens]);

  useLayoutEffect(() => {
    sync();
  }, [sync]);

  useEffect(() => {
    const u1 = mvX.on("change", sync);
    const u2 = mvY.on("change", sync);
    return () => {
      u1();
      u2();
    };
  }, [mvX, mvY, sync]);

  const dragRef = useRef({ active: false, pointerId: -1, sx: 0, sy: 0, ox: 0, oy: 0, scale: 1 });

  const finishSpiritDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    animX.current = animate(mvX, 0, DETENT_SPRING);
    animY.current = animate(mvY, 0, DETENT_SPRING);
  };

  return (
    <div className="flex flex-col items-center gap-3 select-none">
    <div
      ref={wellRef}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animX.current?.stop();
        animY.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        const scale = e.currentTarget.offsetWidth
          ? e.currentTarget.getBoundingClientRect().width / e.currentTarget.offsetWidth
          : 1;
        dragRef.current = {
          active: true,
          pointerId: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          ox: mvX.get(),
          oy: mvY.get(),
          scale: scale || 1,
        };
        setIsDragging(true);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d.active || d.pointerId !== e.pointerId) return;
        let nx = clamp(d.ox + (e.clientX - d.sx) / d.scale, -62, 62);
        let ny = clamp(d.oy + (e.clientY - d.sy) / d.scale, -62, 62);
        // Dead-zero magnetic detent snap zone
        if (Math.hypot(nx, ny) < 6) {
          nx *= 0.2;
          ny *= 0.2;
        }
        mvX.set(nx);
        mvY.set(ny);
      }}
      onPointerUp={finishSpiritDrag}
      onPointerCancel={finishSpiritDrag}
      style={{
        width: 192,
        height: 192,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
      }}
      className={[
        "relative flex items-center justify-center rounded-full select-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Horizontal Crosshair Ticks */}
      <div className="pointer-events-none absolute flex w-[154px] items-center justify-between">
        {Array.from({ length: 11 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              hTicksRef.current[i] = n;
            }}
            style={{
              width: 4,
              height: i === 5 ? 16 : 10,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
      </div>

      {/* Vertical Crosshair Ticks */}
      <div className="pointer-events-none absolute flex h-[154px] flex-col items-center justify-between">
        {Array.from({ length: 11 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              vTicksRef.current[i] = n;
            }}
            style={{
              width: i === 5 ? 16 : 10,
              height: 4,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
      </div>

      {/* Floating Bubble Pill */}
      <div
        ref={bubbleRef}
        style={{ filter: UNIFIED_SHADOW, zIndex: 20, willChange: "transform" }}
        className="pointer-events-none"
      >
        <motion.div
          animate={{ scale: isDragging ? 0.96 : isLocked ? 1.03 : 1 }}
          transition={PRESS_SPRING}
          style={{ backgroundColor: COLORS.obsidian, color: COLORS.hardwareInk }}
          className="flex h-[34px] w-[66px] items-center justify-center rounded-full"
        >
          <OdometerValue
            value={angleText}
            fontSize={13}
            slotHeight={18}
            charWidth="7.8px"
          />
        </motion.div>
      </div>
    </div>
    <button
      type="button"
      onClick={() => void toggleGyro()}
      aria-pressed={gyroActive}
      style={{
        backgroundColor: gyroActive ? COLORS.obsidian : COLORS.well,
        color: gyroActive ? COLORS.hardwareInk : COLORS.muted,
        boxShadow: gyroActive ? "none" : COLORS.wellHighlight,
        fontFamily: FONT_STACK,
      }}
      className="cursor-pointer rounded-full px-3 py-1 text-[9px] font-semibold tracking-widest transition-colors"
    >
      {gyroActive ? "GYRO ON" : "GYRO"}
    </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 16 / CORNER RADIUS & FRAME MORPHER                                         */
/* -------------------------------------------------------------------------- */

const FRAME_SIZE = 148;
const PERIMETER_TICKS = 16;

export function CornerRadiusMorpher() {
  const [radius, setRadius] = useState(28);
  const [isDragging, setIsDragging] = useState(false);

  const mvR = useMotionValue(28);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(28);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const sync = useCallback((r: number) => {
    const clamped = clamp(r, 0, 74);
    if (frameRef.current) {
      frameRef.current.style.borderRadius = `${clamped.toFixed(1)}px`;
    }
    if (handleRef.current) {
      // Position handle along top-right diagonal proportional to radius
      const offset = lerp(6, 26, clamped / 64);
      handleRef.current.style.transform = `translate3d(-${offset.toFixed(
        1
      )}px, ${offset.toFixed(1)}px, 0)`;
    }
    const norm = clamped / 64;
    for (let i = 0; i < PERIMETER_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const wave = Math.sin(norm * Math.PI * 2 + i * 0.4) * 0.5 + 0.5;
      el.style.transform = `scaleY(${(0.65 + 0.55 * wave).toFixed(3)})`;
      el.style.backgroundColor = mixTickRgb(norm * 0.45 * wave, "obsidian", tokens);
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(mvR.get());
  }, [mvR, sync]);

  useEffect(() => {
    return mvR.on("change", (latest) => {
      sync(latest);
      const rounded = Math.round(clamp(latest, 0, 64));
      if (rounded !== curRef.current) {
        curRef.current = rounded;
        setRadius(rounded);
        playClickRef.current(0.75);
      }
    });
  }, [mvR, sync]);

  const dragRef = useRef({ active: false, pointerId: -1, sx: 0, sy: 0, rawStart: 28, scale: 1 });

  const finishCornerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    animRef.current = animate(
      mvR,
      Math.round(clamp(mvR.get(), 0, 64)),
      DETENT_SPRING
    );
  };

  return (
    <div className="relative flex h-[184px] w-[184px] items-center justify-center select-none">
      {/* Subtle Top/Bottom Perimeter Ticks */}
      <div className="pointer-events-none absolute top-0 flex w-[132px] justify-between">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: 4,
              height: 8,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-0 flex w-[132px] justify-between">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i + 8] = n;
            }}
            style={{
              width: 4,
              height: 8,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
      </div>

      {/* Morphing Soft Recessed Frame (zero 1px borders) */}
      <div
        ref={frameRef}
        style={{
          width: FRAME_SIZE,
          height: FRAME_SIZE,
          backgroundColor: COLORS.well,
          boxShadow: COLORS.wellHighlight,
          borderRadius: 28,
        }}
        className="relative flex items-center justify-center"
      >
        {/* Centered Live Pill */}
        <div
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none flex h-[34px] items-center gap-1 rounded-full px-3.5"
        >
          <span className="text-[11px] font-semibold opacity-60">R:</span>
          <OdometerValue
            value={`${String(radius).padStart(2, "0")}px`}
            fontSize={13}
            slotHeight={18}
            charWidth="7.8px"
          />
        </div>

        {/* Draggable Top-Right Corner Handle */}
        <div
          ref={handleRef}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            animRef.current?.stop();
            e.currentTarget.setPointerCapture(e.pointerId);
            const scale = frameRef.current?.offsetWidth
              ? frameRef.current.getBoundingClientRect().width / frameRef.current.offsetWidth
              : 1;
            dragRef.current = {
              active: true,
              pointerId: e.pointerId,
              sx: e.clientX,
              sy: e.clientY,
              rawStart: invertRubberBand(mvR.get(), 0, 64),
              scale: scale || 1,
            };
            setIsDragging(true);
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (!d.active || d.pointerId !== e.pointerId) return;
            // Pulling inward (down-left) increases radius; pulling outward decreases
            const delta = (((d.sx - e.clientX) + (e.clientY - d.sy)) / d.scale) * 0.6;
            mvR.set(applyRubberBand(d.rawStart + delta, 0, 64, 0.25));
          }}
          onPointerUp={finishCornerDrag}
          onPointerCancel={finishCornerDrag}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            width: 24,
            height: 24,
            backgroundColor: COLORS.obsidian,
            filter: UNIFIED_SHADOW,
            touchAction: "none",
          }}
          className={[
            "flex items-center justify-center rounded-full",
            isDragging ? "cursor-grabbing scale-95" : "cursor-nesw-resize",
          ].join(" ")}
        >
          <div
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: COLORS.hardwareInk }}
          />
        </div>
      </div>
    </div>
  );
}
