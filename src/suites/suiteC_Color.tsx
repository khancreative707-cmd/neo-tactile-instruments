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
  lerp,
  mixTickRgb,
  useInertialDrag,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";
import { useTactileLab } from "../primitives/lab";

/* -------------------------------------------------------------------------- */
/* 22 / PERCEPTUAL SPECTRUM HUE RULER                                         */
/* -------------------------------------------------------------------------- */

function hslToHex(h: number, s: number, l: number): string {
  const s1 = s / 100;
  const l1 = l / 100;
  const a = s1 * Math.min(l1, 1 - l1);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l1 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

const HUE_TICKS = 27;
const HUE_PITCH = 11.5;
const HUE_TRACK_W = (HUE_TICKS - 1) * HUE_PITCH;

export function PerceptualHueRuler() {
  const [hue, setHue] = useState(14); // #FF5A36 area
  const [isDragging, setIsDragging] = useState(false);

  const mvHue = useMotionValue(14);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(14);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { patchEnabled } = useTactileLab();
  const { setOverrides } = useThemeTokens();
  const patchRef = useRef(patchEnabled);
  patchRef.current = patchEnabled;

  const sync = useCallback((h: number) => {
    const clamped = clamp(h, 0, 360);
    const x = (clamped / 360) * HUE_TRACK_W;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }
    for (let i = 0; i < HUE_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tx = i * HUE_PITCH;
      const f = gaussianFactor(Math.abs(tx - x), 40);
      const height = 14 + 34 * f;
      el.style.transform = `scaleY(${(height / 48).toFixed(4)})`;
      el.style.opacity = (0.55 + 0.45 * f).toFixed(3);
    }
  }, []);

  useLayoutEffect(() => {
    sync(mvHue.get());
  }, [mvHue, sync]);

  useEffect(() => {
    return mvHue.on("change", (latest) => {
      sync(latest);
      const rounded = Math.round(clamp(latest, 0, 360));
      if (rounded !== curRef.current) {
        if (Math.abs(rounded - curRef.current) >= 4) playClickRef.current(0.65);
        curRef.current = rounded;
        setHue(rounded);
        if (patchRef.current) {
          setOverrides((prev) => ({ ...prev, accentHue: rounded }));
        }
      }
    });
  }, [mvHue, setOverrides, sync]);

  const ptrId = useRef(-1);
  const hueFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, cx, 0);
    return clamp((local.x / local.width) * 360, 0, 360);
  };

  const hex = hslToHex(hue, 86, 58);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Perceptual spectrum hue ruler"
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={hue}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        mvHue.set(hueFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        mvHue.set(hueFromX(e.clientX));
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        animRef.current = animate(
          mvHue,
          Math.round(mvHue.get()),
          DETENT_SPRING
        );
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
          animate(mvHue, clamp(curRef.current + 5, 0, 360), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvHue, clamp(curRef.current - 5, 0, 360), DETENT_SPRING);
        }
      }}
      style={{
        width: HUE_TRACK_W,
        height: 118,
        touchAction: "none",
      }}
      className={[
        "relative select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Spectrum Capsule Ticks */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 flex items-end justify-between"
        style={{ top: 54, height: 48 }}
      >
        {Array.from({ length: HUE_TICKS }, (_, i) => {
          const tickHue = (i / (HUE_TICKS - 1)) * 360;
          return (
            <div
              key={i}
              ref={(n) => {
                tickRefs.current[i] = n;
              }}
              style={{
                width: 4.5,
                height: 48,
                borderRadius: 9999,
                backgroundColor: `hsl(${tickHue}, 82%, 60%)`,
                transformOrigin: "bottom center",
                willChange: "transform, opacity",
              }}
            />
          );
        })}
      </div>

      {/* Matte-Black Lollipop Pill with Color Dot + Rolling Hex */}
      <div
        ref={headRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-20 flex flex-col items-center"
        style={{ filter: UNIFIED_SHADOW, willChange: "transform" }}
      >
        <div
          className="flex h-[36px] items-center gap-2 rounded-full px-3.5"
          style={{ backgroundColor: COLORS.obsidian }}
        >
          <div
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: hex }}
          />
          <OdometerValue
            value={hex}
            fontSize={12}
            slotHeight={18}
            charWidth="7.5px"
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
/* 23 / KELVIN COLOR TEMPERATURE DIAL                                         */
/* -------------------------------------------------------------------------- */

const K_MIN = 2700;
const K_MAX = 6500;
const K_TICKS = 25;
const K_PITCH = 12.5;
const K_TRACK_W = (K_TICKS - 1) * K_PITCH;

function kelvinToRgb(k: number): string {
  const t = clamp((k - K_MIN) / (K_MAX - K_MIN), 0, 1);
  // Warm tungsten #FF9B42 -> crisp neutral #F4F5F8 -> cool daylight #A8D4FF
  if (t < 0.5) {
    const u = t * 2;
    return `rgb(${Math.round(lerp(255, 224, u))}, ${Math.round(
      lerp(155, 226, u)
    )}, ${Math.round(lerp(66, 232, u))})`;
  }
  const u = (t - 0.5) * 2;
  return `rgb(${Math.round(lerp(224, 152, u))}, ${Math.round(
    lerp(226, 206, u)
  )}, ${Math.round(lerp(232, 255, u))})`;
}

export function KelvinTempDial() {
  const [kelvin, setKelvin] = useState(4800);
  const [isDragging, setIsDragging] = useState(false);

  const mvK = useMotionValue(4800);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(4800);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const sync = useCallback((k: number) => {
    const c = clamp(k, K_MIN, K_MAX);
    const x = ((c - K_MIN) / (K_MAX - K_MIN)) * K_TRACK_W;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }
    for (let i = 0; i < K_TICKS; i++) {
      const el = tickRefs.current[i];
      if (!el) continue;
      const tx = i * K_PITCH;
      const f = gaussianFactor(Math.abs(tx - x), 42);
      const h = 14 + 32 * f;
      const tickK = K_MIN + (i / (K_TICKS - 1)) * (K_MAX - K_MIN);
      el.style.transform = `scaleY(${(h / 46).toFixed(4)})`;
      el.style.backgroundColor = kelvinToRgb(lerp(tickK, c, f * 0.4));
    }
  }, []);

  useLayoutEffect(() => {
    sync(mvK.get());
  }, [mvK, sync]);

  useEffect(() => {
    return mvK.on("change", (latest) => {
      sync(latest);
      const stepped = Math.round(clamp(latest, K_MIN, K_MAX) / 100) * 100;
      if (stepped !== curRef.current) {
        curRef.current = stepped;
        setKelvin(stepped);
        playClickRef.current(0.75);
      }
    });
  }, [mvK, sync]);

  const ptrId = useRef(-1);
  const kFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 4800;
    const local = getLocalCoords(el, cx, 0);
    const rel = clamp(local.x / local.width, 0, 1);
    return K_MIN + rel * (K_MAX - K_MIN);
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Kelvin color temperature dial"
      aria-valuemin={K_MIN}
      aria-valuemax={K_MAX}
      aria-valuenow={kelvin}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        animRef.current?.stop();
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        mvK.set(kFromX(e.clientX));
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        mvK.set(kFromX(e.clientX));
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        animRef.current = animate(
          mvK,
          Math.round(mvK.get() / 100) * 100,
          DETENT_SPRING
        );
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
          animate(mvK, clamp(curRef.current + 100, K_MIN, K_MAX), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvK, clamp(curRef.current - 100, K_MIN, K_MAX), DETENT_SPRING);
        }
      }}
      style={{ width: K_TRACK_W, height: 118, touchAction: "none" }}
      className={[
        "relative select-none outline-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 flex items-end justify-between"
        style={{ top: 54, height: 46 }}
      >
        {Array.from({ length: K_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: 4.5,
              height: 46,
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
          className="flex h-[36px] items-center gap-1.5 rounded-full px-3.5"
          style={{ backgroundColor: COLORS.obsidian }}
        >
          <div
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: kelvinToRgb(kelvin) }}
          />
          <OdometerValue
            value={`${kelvin}K`}
            fontSize={13}
            slotHeight={18}
            charWidth="8px"
            className="text-[var(--hardware-ink)]"
          />
        </div>
        <div
          className="rounded-full"
          style={{
            width: 5,
            height: 74,
            marginTop: -2,
            backgroundColor: COLORS.obsidian,
          }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 24 / OPTICAL LOUPE & DOT-MATRIX DENSITY INSPECTOR                          */
/* -------------------------------------------------------------------------- */

const LOUPE_W = 220;
const LOUPE_H = 156;
const LOUPE_COLS = 11;
const LOUPE_ROWS = 8;

export function OpticalLoupeInspector() {
  const [density, setDensity] = useState(74);
  const [isDragging, setIsDragging] = useState(false);

  const mvX = useMotionValue(LOUPE_W * 0.52);
  const mvY = useMotionValue(LOUPE_H * 0.48);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const curDensRef = useRef(74);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;
  const { tokens } = useThemeTokens();

  const sync = useCallback(() => {
    const lx = mvX.get();
    const ly = mvY.get();
    if (ringRef.current) {
      ringRef.current.style.transform = `translate3d(${lx.toFixed(
        1
      )}px, ${ly.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    let densitySum = 0;
    for (let r = 0; r < LOUPE_ROWS; r++) {
      for (let c = 0; c < LOUPE_COLS; c++) {
        const idx = r * LOUPE_COLS + c;
        const el = dotRefs.current[idx];
        if (!el) continue;
        const dx = ((c + 0.5) / LOUPE_COLS) * LOUPE_W - lx;
        const dy = ((r + 0.5) / LOUPE_ROWS) * LOUPE_H - ly;
        const dist = Math.hypot(dx, dy);
        const f = gaussianFactor(dist, 34);
        // Subtle spatial optical density variation across the grid
        const localPattern = 0.65 + 0.35 * Math.sin(c * 0.55 + r * 0.45);
        densitySum += f * localPattern;

        const scale = 0.75 + 1.55 * f * localPattern;
        el.style.transform = `scale(${scale.toFixed(3)})`;
        el.style.backgroundColor = mixTickRgb(f * 0.9, "obsidian", tokens);
      }
    }
    const pct = Math.round(clamp(densitySum * 11, 18, 99));
    if (pct !== curDensRef.current) {
      if (Math.abs(pct - curDensRef.current) >= 4) playClickRef.current(0.5);
      curDensRef.current = pct;
      setDensity(pct);
    }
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

  const ptrId = useRef(-1);
  const moveLoupe = (cx: number, cy: number) => {
    const el = fieldRef.current;
    if (!el) return;
    const local = getLocalCoords(el, cx, cy);
    mvX.set(clamp(local.x, 24, LOUPE_W - 24));
    mvY.set(clamp(local.y, 24, LOUPE_H - 24));
  };

  return (
    <div
      ref={fieldRef}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        ptrId.current = e.pointerId;
        setIsDragging(true);
        moveLoupe(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (ptrId.current !== e.pointerId) return;
        moveLoupe(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (ptrId.current !== e.pointerId) return;
        ptrId.current = -1;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={(e) => {
        if (ptrId.current === e.pointerId) {
          ptrId.current = -1;
          setIsDragging(false);
        }
      }}
      style={{
        width: LOUPE_W,
        height: LOUPE_H,
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        touchAction: "none",
      }}
      className={[
        "relative overflow-hidden rounded-[24px] select-none",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Dot Matrix Field */}
      <div className="pointer-events-none grid h-full w-full grid-cols-11 grid-rows-8 place-items-center p-2">
        {Array.from({ length: LOUPE_COLS * LOUPE_ROWS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              dotRefs.current[i] = n;
            }}
            style={{
              width: 4.5,
              height: 4.5,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              willChange: "transform",
            }}
          />
        ))}
      </div>

      {/* Floating Magnifying Ring + Attached Readout Pill */}
      <div
        ref={ringRef}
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
          style={{
            width: 54,
            height: 54,
            boxShadow: `inset 0 0 0 4.5px ${tokens.hardwareBg}`,
          }}
          className="rounded-full"
        />
        <div
          style={{ backgroundColor: COLORS.obsidian, color: COLORS.hardwareInk }}
          className="-mt-2 flex h-6 items-center justify-center rounded-full px-2.5"
        >
          <OdometerValue
            value={`${density}%`}
            fontSize={11}
            slotHeight={15}
            charWidth="6.8px"
          />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 25 / BIPOLAR EXPOSURE COMPENSATION BAR (-3.0 to +3.0 EV)                   */
/* -------------------------------------------------------------------------- */

const EV_STEPS = 30; // -15 .. +15 in 0.2 EV steps
const EV_PITCH = 10;
const EV_TRACK_W = EV_STEPS * EV_PITCH; // 300px

export function BipolarExposureBar() {
  const [step, setStep] = useState(4); // +0.8 EV
  const [isDragging, setIsDragging] = useState(false);

  const mvStep = useMotionValue(4);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const curRef = useRef(4);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const sync = useCallback((s: number) => {
    const clamped = clamp(s, -15, 15);
    const x = ((clamped + 15) / 30) * EV_TRACK_W;
    if (headRef.current) {
      headRef.current.style.transform = `translate3d(${x.toFixed(
        2
      )}px, 0, 0) translateX(-50%)`;
    }

    for (let i = -15; i <= 15; i++) {
      const el = tickRefs.current[i + 15];
      if (!el) continue;
      const tx = ((i + 15) / 30) * EV_TRACK_W;
      const f = gaussianFactor(Math.abs(tx - x), 32);
      const isCenter = i === 0;
      const inTrail =
        clamped >= 0 ? i >= 0 && i <= clamped : i <= 0 && i >= clamped;

      const baseH = isCenter ? 28 : inTrail ? 20 : 13;
      const h = baseH + 22 * f;
      el.style.transform = `scaleY(${(h / 44).toFixed(3)})`;
      el.style.backgroundColor =
        isCenter || inTrail ? COLORS.obsidian : COLORS.tick;
    }
  }, []);

  useLayoutEffect(() => {
    sync(mvStep.get());
  }, [mvStep, sync]);

  useEffect(() => {
    return mvStep.on("change", (latest) => {
      sync(latest);
      const snapped = Math.round(clamp(latest, -15, 15));
      if (snapped !== curRef.current) {
        curRef.current = snapped;
        setStep(snapped);
        playClickRef.current(snapped === 0 ? 1.15 : 0.75);
      }
    });
  }, [mvStep, sync]);

  const ptrId = useRef(-1);
  const stepFromX = (cx: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const local = getLocalCoords(el, cx, 0);
    const rel = clamp(local.x / local.width, 0, 1);
    return rel * 30 - 15;
  };

  const ev = (step * 0.2).toFixed(1);
  const evLabel = step > 0 ? `+${ev}` : step === 0 ? "0.0" : ev;

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Bipolar exposure compensation"
      aria-valuemin={-3}
      aria-valuemax={3}
      aria-valuenow={Number(ev)}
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
          animate(mvStep, clamp(curRef.current + 1, -15, 15), DETENT_SPRING);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          animate(mvStep, clamp(curRef.current - 1, -15, 15), DETENT_SPRING);
        }
      }}
      style={{ width: EV_TRACK_W, height: 114, touchAction: "none" }}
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
        {Array.from({ length: EV_STEPS + 1 }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: i === 15 ? 5 : 4,
              height: 44,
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
          className="flex h-[34px] items-center justify-center rounded-full px-3.5"
          style={{
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            minWidth: 72,
          }}
        >
          <OdometerValue
            value={`${evLabel} EV`}
            fontSize={12}
            slotHeight={18}
            charWidth="7.5px"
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

/* -------------------------------------------------------------------------- */
/* 26 / ALGORITHMIC PATTERN & DITHER SWITCHER                                 */
/* -------------------------------------------------------------------------- */

const PATTERNS = ["GRID", "WAVE", "DIAG", "SPIRAL", "NOISE"] as const;
const PSEUDO_NOISE = [
  0.9, 0.2, 0.7, 0.4, 0.8, 0.3, 0.6,
  0.3, 0.8, 0.2, 0.9, 0.5, 0.7, 0.2,
  0.6, 0.4, 0.9, 0.3, 0.7, 0.2, 0.8,
  0.2, 0.7, 0.5, 1.0, 0.3, 0.9, 0.4,
  0.8, 0.3, 0.6, 0.2, 0.9, 0.5, 0.7,
  0.4, 0.9, 0.3, 0.7, 0.2, 0.6, 0.8,
  0.7, 0.2, 0.8, 0.5, 0.4, 0.9, 0.3,
];

export function PatternDitherSwitcher() {
  const [patIdx, setPatIdx] = useState(1);
  const patIdxRef = useRef(1);
  const mvStop = useMotionValue(1);
  const { playClick } = useTactileSound();
  const playClickRef = useRef(playClick);
  playClickRef.current = playClick;

  const { isDragging, springTo, handlers } = useInertialDrag({
    motionValue: mvStop,
    min: 0,
    max: 4,
    pixelsPerUnit: 56,
    axis: "x",
    invertDirection: false,
  });

  useEffect(() => {
    return mvStop.on("change", (latest) => {
      const next = Math.round(clamp(latest, 0, 4));
      if (next !== patIdxRef.current) {
        patIdxRef.current = next;
        setPatIdx(next);
        playClickRef.current(0.95);
      }
    });
  }, [mvStop]);

  const computeDot = (r: number, c: number) => {
    const cx = r - 3;
    const cy = c - 3;
    const dist = Math.hypot(cx, cy);
    if (patIdx === 0) {
      return { scale: 0.95, dark: (r + c) % 2 === 0 };
    }
    if (patIdx === 1) {
      const f = Math.exp(-(dist * dist) / 4.5);
      return { scale: 0.45 + 1.0 * f, dark: f > 0.48 };
    }
    if (patIdx === 2) {
      const d = Math.abs(r - c);
      return { scale: d <= 1 ? 1.25 - d * 0.25 : 0.45, dark: d === 0 };
    }
    if (patIdx === 3) {
      const ang = (Math.atan2(cy, cx) + Math.PI) / (2 * Math.PI);
      const s = 0.5 + 0.8 * Math.abs(Math.sin(dist * 1.4 - ang * Math.PI * 2));
      return { scale: s, dark: s > 0.95 };
    }
    const n = PSEUDO_NOISE[r * 7 + c];
    return { scale: 0.35 + n * 0.95, dark: n > 0.65 };
  };

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      {/* 7x7 Morphing Matrix */}
      <div
        className="grid h-[126px] w-[126px] grid-cols-7 grid-rows-7 place-items-center rounded-[22px] p-3"
        style={{ backgroundColor: COLORS.well, boxShadow: COLORS.wellHighlight }}
      >
        {Array.from({ length: 49 }, (_, i) => {
          const r = Math.floor(i / 7);
          const c = i % 7;
          const { scale, dark } = computeDot(r, c);
          return (
            <motion.div
              key={i}
              animate={{
                scale,
                backgroundColor: dark ? COLORS.obsidian : COLORS.tick,
              }}
              transition={DETENT_SPRING}
              style={{ width: 6, height: 6, borderRadius: 9999 }}
            />
          );
        })}
      </div>

      {/* 5-Detent Matte-Black Switcher */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Pattern dither switcher"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={patIdx}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = clamp((e.clientX - rect.left) / rect.width, 0, 1);
          springTo(Math.round(rel * 4));
          handlers.onPointerDown(e);
        }}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerUp}
        style={{
          width: 240,
          height: 36,
          padding: 4,
          backgroundColor: COLORS.well,
          boxShadow: COLORS.wellHighlight,
          touchAction: "none",
        }}
        className={[
          "relative flex items-center justify-between rounded-full outline-none",
          isDragging ? "cursor-grabbing" : "cursor-pointer",
        ].join(" ")}
      >
        {PATTERNS.map((label, i) => (
          <span
            key={label}
            style={{
              fontFamily: FONT_STACK,
              color: i === patIdx ? "transparent" : COLORS.muted,
            }}
            className="z-0 flex-1 text-center text-[9px] font-semibold tracking-wider"
          >
            {label}
          </span>
        ))}
        <motion.div
          animate={{ x: patIdx * 46 }}
          transition={DETENT_SPRING}
          style={{
            position: "absolute",
            left: 4,
            width: 48,
            height: 28,
            backgroundColor: COLORS.obsidian,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
          }}
          className="pointer-events-none z-10 flex items-center justify-center rounded-full"
        >
          <OdometerValue
            value={PATTERNS[patIdx]}
            fontSize={9}
            slotHeight={14}
            charWidth="6.4px"
          />
        </motion.div>
      </div>
    </div>
  );
}
