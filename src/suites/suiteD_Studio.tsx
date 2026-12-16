import {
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
  clamp,
  gaussianFactor,
  getLocalCoords,
  mixTickRgb,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";
import { useTactileLab } from "../primitives/lab";

/* -------------------------------------------------------------------------- */
/* 27 / TACTILE CAPSULE BAR CHART WITH SCRUBBING NEEDLE                       */
/* -------------------------------------------------------------------------- */

const CHART_DATA = [34, 52, 46, 78, 64, 88, 94, 71, 58, 82, 49, 67, 41, 60];
const CHART_PITCH = 20;
const CHART_PAD = 4;
const CHART_W = (CHART_DATA.length - 1) * CHART_PITCH + CHART_PAD * 2;

export function TactileBarChart() {
  const [activeIdx, setActiveIdx] = useState(6);
  const [isDragging, setIsDragging] = useState(false);

  const mvIdx = useMotionValue(6);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(6);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const sync = useCallback((live: number) => {
    const x = CHART_PAD + clamp(live, 0, CHART_DATA.length - 1) * CHART_PITCH;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }
    const nearest = Math.round(clamp(live, 0, CHART_DATA.length - 1));
    for (let i = 0; i < CHART_DATA.length; i++) {
      const el = barRefs.current[i];
      if (!el) continue;
      const bx = CHART_PAD + i * CHART_PITCH;
      const f = gaussianFactor(Math.abs(bx - x), 24);
      const baseRatio = CHART_DATA[i] / 100;
      const lifted = clamp(baseRatio + 0.14 * f, 0.15, 1);
      el.style.transform = `scaleY(${lifted.toFixed(4)})`;
      el.style.backgroundColor =
        i === nearest ? tokens.tickActive : mixTickRgb(f * 0.4, "mid", tokens);
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(mvIdx.get());
  }, [mvIdx, sync]);

  useEffect(() => {
    return mvIdx.on("change", (latest) => {
      sync(latest);
      const next = Math.round(clamp(latest, 0, CHART_DATA.length - 1));
      if (next !== curRef.current) {
        curRef.current = next;
        setActiveIdx(next);
        playClickRef.current(0.8);
      }
    });
  }, [mvIdx, sync]);

  const ptrId = useRef(-1);
  const idxFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, cx, 0);
    return clamp(
      ((local.x - CHART_PAD) / (local.width - CHART_PAD * 2)) *
        (CHART_DATA.length - 1),
      0,
      CHART_DATA.length - 1
    );
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Tactile capsule bar chart"
      aria-valuemin={0}
      aria-valuemax={CHART_DATA.length - 1}
      aria-valuenow={activeIdx}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        mvIdx.set(idxFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        mvIdx.set(idxFromX(e.clientX));
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        animRef.current = animate(mvIdx, Math.round(mvIdx.get()), DETENT_SPRING);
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
          animate(mvIdx, clamp(curRef.current + 1, 0, CHART_DATA.length - 1), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvIdx, clamp(curRef.current - 1, 0, CHART_DATA.length - 1), DETENT_SPRING);
        }
      }}
      style={{ width: CHART_W, height: 132, touchAction: "none" }}
      className={[
        "relative select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-pointer",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0"
        style={{ top: 52, height: 64 }}
      >
        {CHART_DATA.map((_, i) => (
          <div
            key={i}
            ref={(n) => {
              barRefs.current[i] = n;
            }}
            style={{
              position: "absolute",
              left: CHART_PAD + i * CHART_PITCH - 3.5,
              bottom: 0,
              width: 7,
              height: 64,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "bottom center",
              willChange: "transform",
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
          className="flex h-[34px] w-[58px] items-center justify-center rounded-full"
          style={{ backgroundColor: COLORS.obsidian, color: COLORS.hardwareInk }}
        >
          <OdometerValue
            value={String(CHART_DATA[activeIdx]).padStart(2, "0")}
            fontSize={14}
            slotHeight={20}
            charWidth="9px"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 4.5,
            height: 92,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 28 / INTERACTIVE SPARKLINE LOUPE                                           */
/* -------------------------------------------------------------------------- */

const SPARK_PTS = [
  { x: 0, y: 74, delta: -4.2 },
  { x: 40, y: 66, delta: 1.8 },
  { x: 80, y: 72, delta: -1.1 },
  { x: 120, y: 44, delta: 8.6 },
  { x: 160, y: 50, delta: 6.4 },
  { x: 200, y: 26, delta: 14.8 },
  { x: 240, y: 34, delta: 11.2 },
  { x: 280, y: 18, delta: 19.4 },
];
const SPARK_W = 280;
const SPARK_H = 92;

function catmullRomPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(
      1
    )} ${cp2y.toFixed(1)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const SPARK_PATH = catmullRomPath(SPARK_PTS);

export function InteractiveSparklineLoupe() {
  const [milestoneIdx, setMilestoneIdx] = useState(5);
  const [isDragging, setIsDragging] = useState(false);

  const mvX = useMotionValue(SPARK_PTS[5].x);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const gridRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(5);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const yAtX = (x: number) => {
    const clamped = clamp(x, 0, SPARK_W);
    const seg = clamped / 40;
    const i = Math.min(SPARK_PTS.length - 2, Math.floor(seg));
    const t = seg - i;
    const p1 = SPARK_PTS[i];
    const p2 = SPARK_PTS[i + 1];
    // Smooth cosine interp matching spline height closely
    const mu = (1 - Math.cos(t * Math.PI)) / 2;
    return p1.y * (1 - mu) + p2.y * mu;
  };

  const sync = useCallback((x: number) => {
    const c = clamp(x, 0, SPARK_W);
    const y = yAtX(c);
    if (nodeRef.current) {
      nodeRef.current.style.transform = `translate3d(${c.toFixed(
        2
      )}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }
    for (let i = 0; i < 21; i++) {
      const el = gridRefs.current[i];
      if (!el) continue;
      const gx = (i / 20) * SPARK_W;
      const f = gaussianFactor(Math.abs(gx - c), 26);
      el.style.transform = `scaleY(${(0.5 + 0.5 * f).toFixed(3)})`;
      el.style.backgroundColor = mixTickRgb(f * 0.75, "obsidian", tokens);
    }
  }, [tokens]);

  useLayoutEffect(() => {
    sync(mvX.get());
  }, [mvX, sync]);

  useEffect(() => {
    return mvX.on("change", (latest) => {
      sync(latest);
      const nearest = clamp(Math.round(latest / 40), 0, SPARK_PTS.length - 1);
      if (nearest !== curRef.current) {
        curRef.current = nearest;
        setMilestoneIdx(nearest);
        playClickRef.current(0.85);
      }
    });
  }, [mvX, sync]);

  const ptrId = useRef(-1);
  const xFromEvt = (cx: number) => {
    const el = wrapRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, cx, 0);
    return clamp(local.x, 0, SPARK_W);
  };

  const dVal = SPARK_PTS[milestoneIdx].delta;
  const deltaStr = `${dVal >= 0 ? "+" : ""}${dVal.toFixed(1)}%`;

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div
        ref={wrapRef}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          animRef.current?.stop();
          e.currentTarget.setPointerCapture(e.pointerId);
          ptrId.current = e.pointerId;
          setIsDragging(true);
          mvX.set(xFromEvt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (ptrId.current !== e.pointerId) return;
          mvX.set(xFromEvt(e.clientX));
        }}
        onPointerUp={(e) => {
          if (ptrId.current !== e.pointerId) return;
          ptrId.current = -1;
          setIsDragging(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          const snapIdx = clamp(Math.round(mvX.get() / 40), 0, SPARK_PTS.length - 1);
          animRef.current = animate(mvX, SPARK_PTS[snapIdx].x, DETENT_SPRING);
        }}
        onPointerCancel={(e) => {
          if (ptrId.current === e.pointerId) {
            ptrId.current = -1;
            setIsDragging(false);
          }
        }}
        style={{ width: SPARK_W, height: SPARK_H, touchAction: "none" }}
        className={[
          "relative",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        {/* Background Vertical Grid Ticks */}
        <div className="pointer-events-none absolute inset-0 flex items-end justify-between">
          {Array.from({ length: 21 }, (_, i) => (
            <div
              key={i}
              ref={(n) => {
                gridRefs.current[i] = n;
              }}
              style={{
                width: 3.5,
                height: SPARK_H,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                opacity: 0.35,
                transformOrigin: "bottom center",
              }}
            />
          ))}
        </div>

        {/* Smooth SVG Spline */}
        <svg
          width={SPARK_W}
          height={SPARK_H}
          className="pointer-events-none relative z-10 overflow-visible"
        >
          <path
            d={SPARK_PATH}
            fill="none"
            stroke={COLORS.obsidian}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </svg>

        {/* Draggable Node */}
        <div
          ref={nodeRef}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            zIndex: 20,
            filter: UNIFIED_SHADOW,
            willChange: "transform",
          }}
          className="pointer-events-none flex flex-col items-center"
        >
          <div
            style={{ backgroundColor: COLORS.obsidian, color: COLORS.hardwareInk }}
            className="flex h-6 items-center justify-center rounded-full px-2.5"
          >
            <OdometerValue
              value={deltaStr}
              fontSize={11}
              slotHeight={15}
              charWidth="6.8px"
            />
          </div>
          <div
            style={{ backgroundColor: COLORS.obsidian }}
            className="mt-1 h-3 w-3 rounded-full"
          />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 29 / COUPLED PARAMETRIC EQ WAVE                                            */
/* -------------------------------------------------------------------------- */

const EQ_BANDS = ["60", "160", "400", "1K", "2.5K", "6K", "12K"];
const EQ_H = 128;

export function CoupledParametricEQ() {
  const [gains, setGains] = useState([28, 46, 68, 82, 66, 48, 34]); // 0..100
  const [activeBand, setActiveBand] = useState<number | null>(null);
  const gainsRef = useRef(gains);
  const stemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pillRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ptrInfo = useRef({ active: false, id: -1, band: 0, startY: 0, scale: 1, startGains: gains });
  const { playClick } = useTactileSound();

  const sync = useCallback((vals: number[]) => {
    for (let i = 0; i < vals.length; i++) {
      const g = clamp(vals[i], 8, 96);
      const yPos = ((100 - g) / 100) * (EQ_H - 22) + 11;
      const stem = stemRefs.current[i];
      const pill = pillRefs.current[i];
      if (pill) {
        pill.style.transform = `translate3d(-50%, ${yPos.toFixed(1)}px, 0) translateY(-50%)`;
      }
      if (stem) {
        stem.style.transform = `scaleY(${(g / 100).toFixed(3)})`;
      }
    }
  }, []);

  useLayoutEffect(() => {
    sync(gainsRef.current);
  }, [sync]);

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div className="flex items-end gap-5">
        {EQ_BANDS.map((freq, i) => (
          <div
            key={freq}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const scale = e.currentTarget.offsetHeight
                ? e.currentTarget.getBoundingClientRect().height / e.currentTarget.offsetHeight
                : 1;
              ptrInfo.current = {
                active: true,
                id: e.pointerId,
                band: i,
                startY: e.clientY,
                scale: scale || 1,
                startGains: [...gainsRef.current],
              };
              setActiveBand(i);
            }}
            onPointerMove={(e) => {
              const p = ptrInfo.current;
              if (!p.active || p.id !== e.pointerId || p.band !== i) return;
              const deltaPct = (((p.startY - e.clientY) / p.scale) / (EQ_H - 22)) * 100;
              const next = p.startGains.map((base, j) => {
                // Gaussian coupling to neighboring bands!
                const coupling = gaussianFactor(Math.abs(j - i), 1.35);
                return Math.round(clamp(base + deltaPct * coupling, 8, 96));
              });
              if (next[i] !== gainsRef.current[i]) {
                if (Math.abs(next[i] - gainsRef.current[i]) >= 4) playClick(0.6);
                gainsRef.current = next;
                sync(next);
                setGains(next);
              }
            }}
            onPointerUp={(e) => {
              if (ptrInfo.current.id !== e.pointerId) return;
              ptrInfo.current.active = false;
              setActiveBand(null);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
            onPointerCancel={(e) => {
              if (ptrInfo.current.id === e.pointerId) {
                ptrInfo.current.active = false;
                setActiveBand(null);
              }
            }}
            style={{ height: EQ_H, touchAction: "none" }}
            className={[
              "relative flex w-7 flex-col items-center justify-end",
              activeBand === i ? "cursor-grabbing" : "cursor-ns-resize",
            ].join(" ")}
          >
            {/* Background Stem */}
            <div
              style={{
                width: 4.5,
                height: EQ_H,
                borderRadius: 9999,
                backgroundColor: COLORS.well,
              }}
            />
            {/* Active Stem */}
            <div
              ref={(n) => {
                stemRefs.current[i] = n;
              }}
              style={{
                position: "absolute",
                bottom: 0,
                width: 4.5,
                height: EQ_H,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                transformOrigin: "bottom center",
                willChange: "transform",
              }}
            />
            {/* Floating Matte-Black Micro-Pill */}
            <div
              ref={(n) => {
                pillRefs.current[i] = n;
              }}
              style={{
                position: "absolute",
                left: "50%",
                top: 0,
                width: 22,
                height: 12,
                borderRadius: 9999,
                backgroundColor: COLORS.obsidian,
                filter: UNIFIED_SHADOW,
                willChange: "transform",
              }}
            />
          </div>
        ))}
      </div>

      {/* Frequency Labels */}
      <div className="flex items-center gap-5">
        {EQ_BANDS.map((freq, i) => (
          <span
            key={freq}
            className="w-7 text-center text-[9px] font-semibold tracking-wider"
            style={{
              color: activeBand === i ? COLORS.obsidian : COLORS.muted,
              fontFamily: FONT_STACK,
            }}
          >
            {freq}
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 30 / INERTIAL SCRATCH PLATTER & PITCH TURNTABLE                            */
/* -------------------------------------------------------------------------- */

const PLATTER_SIZE = 194;
const PLATTER_C = PLATTER_SIZE / 2;

export function InertialScratchPlatter() {
  const [pitchStr, setPitchStr] = useState("+0.0%");
  const [spinning, setSpinning] = useState(true);

  const angleMv = useMotionValue(0);
  const discRef = useRef<HTMLDivElement | null>(null);
  const platterRef = useRef<HTMLDivElement | null>(null);
  const velRef = useRef(54); // deg/sec base 33rpm-style visual speed
  const dragRef = useRef({
    active: false,
    id: -1,
    prevDeg: 0,
    lastTime: 0,
    instVel: 0,
  });
  const lastTextRef = useRef("+0.0%");
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  useEffect(() => {
    return angleMv.on("change", (deg) => {
      if (discRef.current) {
        discRef.current.style.transform = `rotate(${deg.toFixed(2)}deg)`;
      }
    });
  }, [angleMv]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const baseSpeed = spinning ? 54 : 0;

      if (!dragRef.current.active) {
        // Decay velocity back toward baseSpeed
        velRef.current += (baseSpeed - velRef.current) * Math.min(1, dt * 3.5);
        angleMv.set(angleMv.get() + velRef.current * dt);
      }

      const relPct = clamp(((velRef.current - baseSpeed) / 180) * 12, -12, 12);
      const txt = `${relPct >= 0 ? "+" : ""}${relPct.toFixed(1)}%`;
      if (txt !== lastTextRef.current) {
        lastTextRef.current = txt;
        setPitchStr(txt);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [angleMv, spinning]);

  const degFromEvt = (cx: number, cy: number) => {
    const el = platterRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, cx, cy);
    return (
      (Math.atan2(
        local.x - local.width / 2,
        -(local.y - local.height / 2)
      ) *
        180) /
      Math.PI
    );
  };

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <div
        ref={platterRef}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            active: true,
            id: e.pointerId,
            prevDeg: degFromEvt(e.clientX, e.clientY),
            lastTime: performance.now(),
            instVel: 0,
          };
          playClickRef.current(0.8);
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active || d.id !== e.pointerId) return;
          const deg = degFromEvt(e.clientX, e.clientY);
          let dDeg = deg - d.prevDeg;
          if (dDeg > 180) dDeg -= 360;
          if (dDeg < -180) dDeg += 360;
          const now = performance.now();
          const dt = Math.max(0.004, (now - d.lastTime) / 1000);
          d.instVel = clamp(dDeg / dt, -520, 520);
          velRef.current = d.instVel;
          d.prevDeg = deg;
          d.lastTime = now;
          angleMv.set(angleMv.get() + dDeg);
        }}
        onPointerUp={(e) => {
          const d = dragRef.current;
          if (!d.active || d.id !== e.pointerId) return;
          d.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          if (performance.now() - d.lastTime < 60) {
            velRef.current = d.instVel;
          } else {
            velRef.current = 0;
          }
        }}
        onPointerCancel={(e) => {
          const d = dragRef.current;
          if (d.active && d.id === e.pointerId) {
            d.active = false;
            velRef.current = 0;
          }
        }}
        style={{
          width: PLATTER_SIZE,
          height: PLATTER_SIZE,
          backgroundColor: COLORS.well,
          boxShadow: COLORS.wellHighlight,
          touchAction: "none",
        }}
        className="relative flex cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
      >
        {/* Rotating Concentric Tick Disc */}
        <div
          ref={discRef}
          className="pointer-events-none absolute inset-0"
          style={{ willChange: "transform" }}
        >
          {[48, 66, 82].map((r, ringIdx) => {
            const count = 12 + ringIdx * 6;
            return Array.from({ length: count }, (_, i) => {
              const ang = (i / count) * 360;
              const isStrobe = ringIdx === 2 && i % 4 === 0;
              return (
                <div
                  key={`${ringIdx}-${i}`}
                  style={{
                    position: "absolute",
                    left: PLATTER_C,
                    top: PLATTER_C - 4,
                    marginLeft: -2,
                    width: 4,
                    height: isStrobe ? 10 : 6,
                    borderRadius: 9999,
                    backgroundColor: isStrobe ? COLORS.obsidian : COLORS.tick,
                    transformOrigin: "50% 4px",
                    transform: `rotate(${ang}deg) translate3d(0, -${r}px, 0)`,
                  }}
                />
              );
            });
          })}
        </div>

        {/* Center Matte-Black Pitch Readout */}
        <div
          style={{
            width: 78,
            height: 78,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none relative z-10 flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={pitchStr}
            fontSize={13}
            slotHeight={18}
            charWidth="7.8px"
          />
        </div>
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={() => {
          playClick(0.9);
          setSpinning((s) => !s);
        }}
        style={{
          backgroundColor: spinning ? COLORS.obsidian : COLORS.well,
          color: spinning ? COLORS.white : COLORS.inkPrimary,
          boxShadow: spinning ? "none" : COLORS.wellHighlight,
          fontFamily: FONT_STACK,
        }}
        className="cursor-pointer rounded-full px-3.5 py-1 text-[10px] font-semibold tracking-widest transition-colors"
      >
        {spinning ? "MOTOR ON" : "MOTOR OFF"}
      </motion.button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 31 / LIVE SPRING PHYSICS TUNER                                             */
/* -------------------------------------------------------------------------- */

function MicroParamSlider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const { playClick } = useTactileSound();
  const ptr = useRef(-1);

  const update = (cx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const local = getLocalCoords(el, cx, 0);
    const rel = clamp((local.x - 8) / Math.max(1, local.width - 16), 0, 1);
    const next = Math.round(min + rel * (max - min));
    if (next !== value) {
      playClick(0.5);
      onChange(next);
    }
  };

  const pct = ((value - min) / (max - min)) * 100;

  return (
    <div className="flex w-[240px] items-center justify-between gap-3">
      <span
        className="w-16 text-[10px] font-semibold tracking-wider"
        style={{ color: COLORS.muted, fontFamily: FONT_STACK }}
      >
        {label}
      </span>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          ptr.current = e.pointerId;
          update(e.clientX);
        }}
        onPointerMove={(e) => {
          if (ptr.current === e.pointerId) update(e.clientX);
        }}
        onPointerUp={(e) => {
          if (ptr.current === e.pointerId) {
            ptr.current = -1;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }
        }}
        onPointerCancel={(e) => {
          if (ptr.current === e.pointerId) ptr.current = -1;
        }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 1;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") {
            e.preventDefault();
            onChange(clamp(value + step, min, max));
          } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
            e.preventDefault();
            onChange(clamp(value - step, min, max));
          }
        }}
        style={{
          backgroundColor: COLORS.well,
          boxShadow: COLORS.wellHighlight,
          touchAction: "none",
        }}
        className="relative flex h-5 flex-1 cursor-ew-resize items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--hardware-bg)]/30"
      >
        <div
          style={{
            left: `calc(8px + (100% - 16px) * ${(pct / 100).toFixed(4)})`,
            backgroundColor: COLORS.obsidian,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 rounded-full"
        />
      </div>
      <span
        className="w-9 text-right text-[11px] font-semibold tabular-nums"
        style={{ color: COLORS.obsidian, fontFamily: FONT_STACK }}
      >
        {value}
      </span>
    </div>
  );
}

export function LiveSpringTuner() {
  const { spring, setSpring, patchEnabled, setPatchEnabled } = useTactileLab();
  const [stiffness, setStiffness] = useState(spring.stiffness);
  const [damping, setDamping] = useState(spring.damping);
  const [mass, setMass] = useState(Math.round(spring.mass * 10)); // 1.0x
  const [side, setSide] = useState<0 | 1>(1);
  const { playClick } = useTactileSound();

  useEffect(() => {
    setStiffness(spring.stiffness);
    setDamping(spring.damping);
    setMass(Math.round(spring.mass * 10));
  }, [spring]);

  const syncToLab = (k: number, d: number, m: number) => {
    if (patchEnabled) {
      setSpring({ stiffness: k, damping: d, mass: m / 10 });
    }
  };

  const triggerBounce = () => {
    playClick(0.9);
    setSide((s) => (s === 0 ? 1 : 0));
  };

  return (
    <div className="flex flex-col items-center gap-3.5 select-none">
      {/* Live Spring Test Track */}
      <div
        onClick={triggerBounce}
        style={{ backgroundColor: COLORS.well, boxShadow: COLORS.wellHighlight }}
        className="relative flex h-12 w-[240px] cursor-pointer items-center justify-between rounded-full px-4"
      >
        {Array.from({ length: 15 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 4,
              height: 14,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
            }}
          />
        ))}
        <motion.div
          animate={{ x: side === 1 ? 182 : 0 }}
          transition={{
            type: "spring",
            stiffness,
            damping,
            mass: mass / 10,
          }}
          style={{
            position: "absolute",
            left: 8,
            width: 42,
            height: 32,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="flex items-center justify-center rounded-full text-[9px] font-semibold tracking-wider"
        >
          GO
        </motion.div>
      </div>

      {/* 3 Coupled Micro-Rulers */}
      <div className="flex flex-col gap-2">
        <MicroParamSlider
          label="STIFF"
          min={100}
          max={600}
          value={stiffness}
          onChange={(v) => {
            setStiffness(v);
            setPatchEnabled(true);
            syncToLab(v, damping, mass);
            setSide((s) => (s === 0 ? 1 : 0));
          }}
        />
        <MicroParamSlider
          label="DAMP"
          min={5}
          max={45}
          value={damping}
          onChange={(v) => {
            setDamping(v);
            setPatchEnabled(true);
            syncToLab(stiffness, v, mass);
            setSide((s) => (s === 0 ? 1 : 0));
          }}
        />
        <MicroParamSlider
          label="MASS"
          min={4}
          max={25}
          value={mass}
          onChange={(v) => {
            setMass(v);
            setPatchEnabled(true);
            syncToLab(stiffness, damping, v);
            setSide((s) => (s === 0 ? 1 : 0));
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 32 / PEAK-HOLD GAIN METER & LIMITER NEEDLE                                 */
/* -------------------------------------------------------------------------- */

const METER_BARS = 16;
const METER_H = 128;

export function PeakHoldGainMeter() {
  const [limitDb, setLimitDb] = useState(-6);
  const limitDbRef = useRef(-6);
  const mvLimit = useMotionValue(0.75); // normalized 0..1 from bottom
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const peakRef = useRef<HTMLDivElement | null>(null);
  const limitNeedleRef = useRef<HTMLDivElement | null>(null);
  const meterRef = useRef<HTMLDivElement | null>(null);
  const peakLevelRef = useRef(0.5);
  const limitNormRef = useRef(0.75);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  useEffect(() => {
    return mvLimit.on("change", (norm) => {
      const c = clamp(norm, 0.2, 0.96);
      limitNormRef.current = c;
      if (limitNeedleRef.current) {
        const y = (1 - c) * METER_H;
        limitNeedleRef.current.style.transform = `translate3d(0, ${y.toFixed(
          1
        )}px, 0) translateY(-50%)`;
      }
      const db = Math.round((c - 1) * 24);
      if (db !== limitDbRef.current) {
        limitDbRef.current = db;
        setLimitDb(db);
        playClickRef.current(0.7);
      }
    });
  }, [mvLimit]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const rawEnergy =
        0.48 +
        0.26 * Math.sin(t * 4.3) +
        0.16 * Math.sin(t * 9.7) +
        0.1 * Math.cos(t * 15.1);
      const level = Math.min(rawEnergy, limitNormRef.current);

      if (level > peakLevelRef.current) {
        peakLevelRef.current = level;
      } else {
        peakLevelRef.current = Math.max(0.1, peakLevelRef.current - dt * 0.28);
      }

      if (peakRef.current) {
        const py = (1 - peakLevelRef.current) * METER_H;
        peakRef.current.style.transform = `translate3d(0, ${py.toFixed(
          1
        )}px, 0)`;
      }

      const activeBars = Math.round(level * METER_BARS);
      for (let i = 0; i < METER_BARS; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const lit = i < activeBars;
        el.style.backgroundColor = lit ? COLORS.obsidian : COLORS.tick;
        el.style.transform = `scaleX(${lit ? 1 : 0.72})`;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const ptrId = useRef(-1);
  const normFromY = (cy: number) => {
    const el = meterRef.current;
    if (!el) return 0.75;
    const local = getLocalCoords(el, 0, cy);
    return clamp(1 - local.y / local.height, 0.2, 0.96);
  };

  return (
    <div className="flex items-center gap-5 select-none">
      {/* Vertical Gain Meter Stack */}
      <div
        ref={meterRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          ptrId.current = e.pointerId;
          mvLimit.set(normFromY(e.clientY));
        }}
        onPointerMove={(e) => {
          if (ptrId.current === e.pointerId) mvLimit.set(normFromY(e.clientY));
        }}
        onPointerUp={(e) => {
          if (ptrId.current === e.pointerId) {
            ptrId.current = -1;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }
        }}
        onPointerCancel={(e) => {
          if (ptrId.current === e.pointerId) ptrId.current = -1;
        }}
        style={{ height: METER_H, touchAction: "none" }}
        className="relative flex w-24 cursor-ns-resize flex-col-reverse justify-between"
      >
        {Array.from({ length: METER_BARS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              barRefs.current[i] = n;
            }}
            style={{
              width: 36,
              height: 4.5,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "left center",
            }}
          />
        ))}

        {/* Gravity Peak-Hold Needle */}
        <div
          ref={peakRef}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 44,
            height: 4.5,
            borderRadius: 9999,
            backgroundColor: COLORS.obsidian,
            willChange: "transform",
          }}
        />

        {/* Draggable Limiter Threshold Needle + Pill */}
        <div
          ref={limitNeedleRef}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            transform: `translate3d(0, ${((1 - 0.75) * METER_H).toFixed(
              1
            )}px, 0) translateY(-50%)`,
            filter: UNIFIED_SHADOW,
            zIndex: 20,
            willChange: "transform",
          }}
          className="pointer-events-none flex items-center"
        >
          <div
            style={{
              width: 38,
              height: 4.5,
              borderRadius: 9999,
              backgroundColor: COLORS.obsidian,
            }}
          />
          <div
            style={{
              backgroundColor: COLORS.obsidian,
              color: COLORS.hardwareInk,
            }}
            className="-ml-1 flex h-[30px] items-center justify-center rounded-full px-3"
          >
            <OdometerValue
              value={`${limitDb}dB`}
              fontSize={11}
              slotHeight={16}
              charWidth="6.8px"
            />
          </div>
        </div>
      </div>

      <span
        className="text-[10px] font-semibold tracking-widest"
        style={{ color: COLORS.muted, fontFamily: FONT_STACK }}
      >
        LIMITER
      </span>
    </div>
  );
}
