import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue } from "framer-motion";
import { OdometerValue } from "../primitives/OdometerText";
import {
  COLORS,
  DETENT_SPRING,
  FONT_STACK,
  PRESS_SPRING,
  UNIFIED_SHADOW,
  clamp,
  gaussianFactor,
  mixTickRgb,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useThemeTokens } from "../primitives/theme";

/* -------------------------------------------------------------------------- */
/* SIGNATURE INTERACTIVE HERO WAVE DIVIDER                                    */
/* -------------------------------------------------------------------------- */

const HERO_TICKS = 48;

export function HeroWaveDivider() {
  const { tokens } = useThemeTokens();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pointerX = useMotionValue(-9999);

  const sync = useCallback(
    (localX: number) => {
      const w = containerRef.current?.clientWidth ?? 800;
      for (let i = 0; i < HERO_TICKS; i++) {
        const el = tickRefs.current[i];
        if (!el) continue;
        const tx = (i / (HERO_TICKS - 1)) * w;
        const d = localX < -100 ? 9999 : Math.abs(tx - localX);
        const f = gaussianFactor(d, 56);
        const scaleY = 0.38 + 0.82 * f;
        el.style.transform = `scaleY(${scaleY.toFixed(3)})`;
        el.style.backgroundColor = mixTickRgb(f * 0.9, "obsidian", tokens);
        el.style.opacity = (0.45 + 0.55 * f).toFixed(3);
      }
    },
    [tokens]
  );

  useLayoutEffect(() => {
    sync(pointerX.get());
  }, [pointerX, sync]);

  useEffect(() => {
    return pointerX.on("change", sync);
  }, [pointerX, sync]);

  return (
    <div
      ref={containerRef}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerX.set(e.clientX - rect.left);
      }}
      onPointerLeave={() => pointerX.set(-9999)}
      aria-hidden="true"
      className="mt-8 flex h-7 w-full items-end justify-between select-none"
    >
      {Array.from({ length: HERO_TICKS }, (_, i) => (
        <div
          key={i}
          ref={(n) => {
            tickRefs.current[i] = n;
          }}
          style={{
            width: 4.5,
            height: 24,
            borderRadius: 9999,
            backgroundColor: COLORS.tick,
            transformOrigin: "bottom center",
            willChange: "transform, opacity",
          }}
        />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SIGNATURE VIEWPORT MICRO-INTERACTION — LIVE GAUSSIAN SCROLL RULER          */
/* -------------------------------------------------------------------------- */

const SCROLL_TICKS = 25;

export function ScrollProgressRuler() {
  const { tokens } = useThemeTokens();
  const [pct, setPct] = useState(0);
  const mvPct = useMotionValue(0);
  const tickRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const lastPctRef = useRef(0);
  const ptrId = useRef(-1);

  const sync = useCallback(
    (p: number) => {
      const norm = clamp(p / 100, 0, 1);
      const activePos = norm * (SCROLL_TICKS - 1);
      for (let i = 0; i < SCROLL_TICKS; i++) {
        const el = tickRefs.current[i];
        if (!el) continue;
        const f = gaussianFactor(Math.abs(i - activePos), 2.2);
        const scaleX = 0.48 + 0.72 * f;
        el.style.transform = `scaleX(${scaleX.toFixed(3)})`;
        el.style.backgroundColor = mixTickRgb(f, "obsidian", tokens);
        el.style.opacity = (0.45 + 0.55 * f).toFixed(3);
      }
    },
    [tokens]
  );

  useLayoutEffect(() => {
    sync(mvPct.get());
  }, [mvPct, sync]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const next = clamp((window.scrollY / maxScroll) * 100, 0, 100);
      mvPct.set(next);
      const rounded = Math.round(next);
      if (rounded !== lastPctRef.current) {
        lastPctRef.current = rounded;
        setPct(rounded);
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [mvPct]);

  useEffect(() => {
    return mvPct.on("change", sync);
  }, [mvPct, sync]);

  const scrollToClientY = (clientY: number) => {
    const r = rulerRef.current?.getBoundingClientRect();
    if (!r) return;
    const rel = clamp((clientY - r.top) / r.height, 0, 1);
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    window.scrollTo({ top: rel * maxScroll, behavior: "instant" as ScrollBehavior });
  };

  return (
    <aside
      aria-label="Page scroll progress ruler"
      className="fixed top-1/2 right-3.5 z-30 hidden -translate-y-1/2 flex-col items-end gap-2.5 xl:flex select-none"
    >
      <div
        style={{
          backgroundColor: COLORS.hardwareBg,
          color: COLORS.hardwareInk,
          filter: UNIFIED_SHADOW,
        }}
        className="flex h-6 min-w-[44px] items-center justify-center rounded-full px-2"
      >
        <OdometerValue
          value={`${String(pct).padStart(2, "0")}%`}
          fontSize={10}
          slotHeight={14}
          charWidth="6.2px"
        />
      </div>

      <div
        ref={rulerRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          ptrId.current = e.pointerId;
          scrollToClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (ptrId.current === e.pointerId) scrollToClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          if (ptrId.current === e.pointerId) {
            ptrId.current = -1;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }
        }}
        style={{ touchAction: "none" }}
        className="flex h-[180px] w-7 cursor-ns-resize flex-col items-end justify-between py-1"
      >
        {Array.from({ length: SCROLL_TICKS }, (_, i) => (
          <div
            key={i}
            ref={(n) => {
              tickRefs.current[i] = n;
            }}
            style={{
              width: 20,
              height: 3.5,
              borderRadius: 9999,
              backgroundColor: COLORS.tick,
              transformOrigin: "right center",
              willChange: "transform, opacity",
            }}
          />
        ))}
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* DISTRACTION-FREE "FOCUS STAGE" MODAL (INSPECT MODE)                        */
/* -------------------------------------------------------------------------- */

export interface FocusInstrument {
  num: string;
  title: string;
  suiteLabel: string;
  hint: string;
  render: (resetKey: number) => React.ReactNode;
}

export function FocusStageModal({
  instrument,
  onClose,
}: {
  instrument: FocusInstrument | null;
  onClose: () => void;
}) {
  const { mode, toggleTheme } = useThemeTokens();
  const { playClick } = useTactileSound();
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    setResetKey(0);
  }, [instrument?.num]);

  useEffect(() => {
    if (!instrument) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [instrument, onClose]);

  return (
    <AnimatePresence>
      {instrument && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${instrument.num} ${instrument.title} focus stage`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          style={{
            backgroundColor:
              mode === "dark"
                ? "rgba(9, 9, 11, 0.72)"
                : "rgba(255, 255, 255, 0.72)",
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md md:p-8"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={DETENT_SPRING}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: COLORS.stage,
              boxShadow:
                "0 0 0 1px var(--hairline), 0 28px 72px rgba(0, 0, 0, 0.22)",
              fontFamily: FONT_STACK,
            }}
            className="theme-transition relative flex w-full max-w-[680px] flex-col rounded-[32px] p-6 md:p-9"
          >
            {/* Modal Top Bar */}
            <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className="text-[11px] font-semibold tracking-[0.16em] tabular-nums"
                  style={{ color: COLORS.inkPrimary }}
                >
                  {instrument.num} / {instrument.title}
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em]"
                  style={{
                    backgroundColor: COLORS.well,
                    color: COLORS.muted,
                    boxShadow: COLORS.wellHighlight,
                  }}
                >
                  {instrument.suiteLabel}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={PRESS_SPRING}
                  onClick={() => {
                    playClick(1);
                    toggleTheme();
                  }}
                  style={{
                    backgroundColor: COLORS.well,
                    color: COLORS.inkPrimary,
                    boxShadow: COLORS.wellHighlight,
                  }}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
                >
                  {mode === "dark" ? "LIGHT" : "DARK"}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={PRESS_SPRING}
                  onClick={() => {
                    playClick(0.85);
                    setResetKey((k) => k + 1);
                  }}
                  style={{
                    backgroundColor: COLORS.well,
                    color: COLORS.inkPrimary,
                    boxShadow: COLORS.wellHighlight,
                  }}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
                >
                  RESET
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={PRESS_SPRING}
                  onClick={() => {
                    playClick(0.9);
                    onClose();
                  }}
                  style={{
                    backgroundColor: COLORS.hardwareBg,
                    color: COLORS.hardwareInk,
                    filter: UNIFIED_SHADOW,
                  }}
                  className="cursor-pointer rounded-full px-3.5 py-1.5 text-[10px] font-semibold tracking-wider"
                >
                  CLOSE · ESC
                </motion.button>
              </div>
            </header>

            {/* Enlarged Interactive Stage */}
            <div className="flex min-h-[300px] w-full items-center justify-center overflow-visible py-4 md:scale-[1.16]">
              {instrument.render(resetKey)}
            </div>

            <footer className="mt-8 flex items-center justify-between">
              <span
                className="text-[11px] font-medium"
                style={{ color: COLORS.muted }}
              >
                {instrument.hint}
              </span>
              <span
                className="text-[10px] font-semibold tracking-widest uppercase"
                style={{ color: COLORS.muted }}
              >
                FOCUS STAGE
              </span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
