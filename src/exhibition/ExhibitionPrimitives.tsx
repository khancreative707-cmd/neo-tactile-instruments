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
import { useTactileLab } from "../primitives/lab";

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
        onPointerCancel={(e) => {
          if (ptrId.current === e.pointerId) ptrId.current = -1;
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
/* DISTRACTION-FREE "FOCUS STAGE" MODAL (INSPECT MODE + CODE DRAWER)          */
/* -------------------------------------------------------------------------- */

export interface FocusInstrument {
  num: string;
  title: string;
  suiteLabel: string;
  hint: string;
  snippet: string;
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
  const { curveOverlay, setCurveOverlay } = useTactileLab();
  const [resetKey, setResetKey] = useState(0);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setResetKey(0);
    setShowCode(false);
    setCopied(false);
  }, [instrument?.num]);

  // Body scroll lock & focus restoration on close
  const isOpen = Boolean(instrument);
  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      openerRef.current?.focus?.();
    };
  }, [isOpen]);

  const copySnippet = () => {
    if (!instrument) return;
    void navigator.clipboard?.writeText(instrument.snippet);
    playClick(1);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <AnimatePresence>
      {instrument && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${instrument.num} ${instrument.title} focus stage`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: "auto" }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={{ duration: 0.16 }}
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
            className="theme-transition relative flex max-h-[90vh] w-full max-w-[700px] flex-col overflow-y-auto rounded-[32px] p-6 md:p-9"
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

              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={PRESS_SPRING}
                  onClick={() => {
                    playClick(0.9);
                    setCurveOverlay(!curveOverlay);
                  }}
                  style={{
                    backgroundColor: curveOverlay
                      ? COLORS.hardwareBg
                      : COLORS.well,
                    color: curveOverlay
                      ? COLORS.hardwareInk
                      : COLORS.inkPrimary,
                    boxShadow: curveOverlay ? "none" : COLORS.wellHighlight,
                  }}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
                >
                  CURVE
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  transition={PRESS_SPRING}
                  onClick={() => {
                    playClick(0.9);
                    setShowCode((s) => !s);
                  }}
                  style={{
                    backgroundColor: showCode
                      ? COLORS.hardwareBg
                      : COLORS.well,
                    color: showCode ? COLORS.hardwareInk : COLORS.inkPrimary,
                    boxShadow: showCode ? "none" : COLORS.wellHighlight,
                  }}
                  className="cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
                >
                  CODE
                </motion.button>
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
            <div className="flex min-h-[290px] w-full items-center justify-center overflow-visible py-4 md:scale-[1.16]">
              {instrument.render(resetKey)}
            </div>

            {/* Collapsible Code Drawer */}
            <AnimatePresence>
              {showCode && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div
                    style={{
                      backgroundColor: COLORS.well,
                      boxShadow: COLORS.wellHighlight,
                    }}
                    className="mt-6 flex items-center justify-between gap-4 rounded-2xl p-4"
                  >
                    <pre
                      className="overflow-x-auto text-[11px] leading-relaxed font-medium"
                      style={{ color: COLORS.inkPrimary }}
                    >
                      <code>{instrument.snippet}</code>
                    </pre>
                    <button
                      type="button"
                      onClick={copySnippet}
                      style={{
                        backgroundColor: COLORS.hardwareBg,
                        color: COLORS.hardwareInk,
                        filter: UNIFIED_SHADOW,
                      }}
                      className="shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-wider"
                    >
                      {copied ? "COPIED" : "COPY"}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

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

/* -------------------------------------------------------------------------- */
/* LIVE 120HZ TELEMETRY HUD PILL                                              */
/* -------------------------------------------------------------------------- */

export function TelemetryHudPill() {
  const { telemetryEnabled, spring, velocityRef } = useTactileLab();
  const [fps, setFps] = useState(60);
  const [vel, setVel] = useState(0);

  useEffect(() => {
    if (!telemetryEnabled) return;
    let raf = 0;
    let frames = 0;
    let last = performance.now();

    const loop = (now: number) => {
      frames++;
      if (now - last >= 400) {
        setFps(Math.round((frames * 1000) / (now - last)));
        setVel(Math.round(Math.abs(velocityRef.current)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [telemetryEnabled, velocityRef]);

  return (
    <AnimatePresence>
      {telemetryEnabled && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.95 }}
          transition={DETENT_SPRING}
          style={{
            backgroundColor: COLORS.hardwareBg,
            color: COLORS.hardwareInk,
            filter: UNIFIED_SHADOW,
            fontFamily: FONT_STACK,
          }}
          className="fixed bottom-5 left-5 z-40 flex items-center gap-3 rounded-full px-4 py-2 text-[10px] font-semibold tracking-wider tabular-nums select-none"
        >
          <span>{fps} FPS</span>
          <span className="opacity-40">·</span>
          <span>VEL {String(vel).padStart(2, "0")}</span>
          <span className="opacity-40">·</span>
          <span>
            K{spring.stiffness} D{spring.damping} M{spring.mass.toFixed(1)}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* COMMAND PALETTE QUICK-JUMP (/ or Cmd+K)                                    */
/* -------------------------------------------------------------------------- */

export function CommandPaletteModal({
  open,
  instruments,
  onSelect,
  onClose,
}: {
  open: boolean;
  instruments: FocusInstrument[];
  onSelect: (item: FocusInstrument) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { mode } = useThemeTokens();
  const { playClick } = useTactileSound();

  const matches = instruments
    .filter((i) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        i.num.includes(q) ||
        i.title.toLowerCase().includes(q) ||
        i.suiteLabel.toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Quick jump command palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: "auto" }}
          exit={{ opacity: 0, pointerEvents: "none" }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          style={{
            backgroundColor:
              mode === "dark"
                ? "rgba(9, 9, 11, 0.68)"
                : "rgba(255, 255, 255, 0.68)",
          }}
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-24 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={DETENT_SPRING}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: COLORS.stage,
              boxShadow:
                "0 0 0 1px var(--hairline), 0 24px 60px rgba(0, 0, 0, 0.22)",
              fontFamily: FONT_STACK,
            }}
            className="w-full max-w-[440px] overflow-hidden rounded-[28px] p-4"
          >
            <div
              style={{
                backgroundColor: COLORS.well,
                boxShadow: COLORS.wellHighlight,
              }}
              className="flex h-10 items-center gap-2 rounded-full px-4"
            >
              <span
                className="text-[11px] font-semibold"
                style={{ color: COLORS.muted }}
              >
                /
              </span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCursor(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setCursor((c) => Math.min(matches.length - 1, c + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setCursor((c) => Math.max(0, c - 1));
                  } else if (e.key === "Enter" && matches[cursor]) {
                    e.preventDefault();
                    playClick(1);
                    onSelect(matches[cursor]);
                    onClose();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    onClose();
                  }
                }}
                placeholder="Jump to instrument # or name…"
                style={{ color: COLORS.inkPrimary }}
                className="w-full bg-transparent text-[13px] font-medium placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-col gap-1">
              {matches.map((item, idx) => {
                const active = idx === cursor;
                return (
                  <button
                    key={item.num}
                    type="button"
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => {
                      playClick(1);
                      onSelect(item);
                      onClose();
                    }}
                    style={{
                      backgroundColor: active
                        ? COLORS.hardwareBg
                        : "transparent",
                      color: active ? COLORS.hardwareInk : COLORS.inkPrimary,
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-full px-4 py-2 text-left text-[11px] font-semibold tracking-wider transition-colors"
                  >
                    <span className="tabular-nums">
                      {item.num} / {item.title}
                    </span>
                    <span className="text-[9px] opacity-60">
                      {item.suiteLabel}
                    </span>
                  </button>
                );
              })}
              {matches.length === 0 && (
                <div
                  className="py-6 text-center text-[11px] font-medium"
                  style={{ color: COLORS.muted }}
                >
                  NO MATCHING INSTRUMENTS
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/* HARDWARE TOKEN WORKBENCH DRAWER                                            */
/* -------------------------------------------------------------------------- */

export function TokenWorkbenchDrawer({ open }: { open: boolean }) {
  const { overrides, setOverrides, resetOverrides } = useThemeTokens();
  const { playClick } = useTactileSound();

  const hueVal = overrides.accentHue;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="mx-auto max-w-[1200px] overflow-hidden px-4 md:px-10"
        >
          <div
            style={{
              backgroundColor: COLORS.stage,
              boxShadow: "0 0 0 1px var(--hairline)",
              fontFamily: FONT_STACK,
            }}
            className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-[24px] px-5 py-3.5"
          >
            <div className="flex flex-wrap items-center gap-5">
              <span
                className="text-[10px] font-semibold tracking-[0.14em]"
                style={{ color: COLORS.muted }}
              >
                TOKEN LAB
              </span>

              {/* Accent Hue Tint Selector */}
              <div className="flex items-center gap-2">
                <span
                  className="text-[10px] font-semibold"
                  style={{ color: COLORS.muted }}
                >
                  ACCENT
                </span>
                {[null, 14, 215, 152, 272].map((h) => {
                  const selected = hueVal === h;
                  return (
                    <button
                      key={String(h)}
                      type="button"
                      onClick={() => {
                        playClick(0.9);
                        setOverrides((p) => ({ ...p, accentHue: h }));
                      }}
                      aria-label={h === null ? "Monochrome hardware" : `Hue ${h}`}
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9999,
                        backgroundColor:
                          h === null
                            ? COLORS.inkPrimary
                            : `hsl(${h}, 78%, 52%)`,
                        boxShadow: selected
                          ? `0 0 0 2px var(--bg-stage), 0 0 0 4px var(--ink-primary)`
                          : "none",
                      }}
                      className="cursor-pointer transition-transform hover:scale-110"
                    />
                  );
                })}
              </div>

              {/* Shadow Depth */}
              <label className="flex items-center gap-2 text-[10px] font-semibold">
                <span style={{ color: COLORS.muted }}>SHADOW</span>
                <input
                  type="range"
                  min={0.3}
                  max={1.8}
                  step={0.1}
                  value={overrides.shadowDepth}
                  onChange={(e) =>
                    setOverrides((p) => ({
                      ...p,
                      shadowDepth: Number(e.target.value),
                    }))
                  }
                  className="w-20 accent-[var(--hardware-bg)]"
                />
              </label>

              {/* Tick Contrast */}
              <label className="flex items-center gap-2 text-[10px] font-semibold">
                <span style={{ color: COLORS.muted }}>TICKS</span>
                <input
                  type="range"
                  min={0.6}
                  max={1.4}
                  step={0.1}
                  value={overrides.tickContrast}
                  onChange={(e) =>
                    setOverrides((p) => ({
                      ...p,
                      tickContrast: Number(e.target.value),
                    }))
                  }
                  className="w-20 accent-[var(--hardware-bg)]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                playClick(0.8);
                resetOverrides();
              }}
              style={{
                backgroundColor: COLORS.well,
                color: COLORS.inkPrimary,
                boxShadow: COLORS.wellHighlight,
              }}
              className="cursor-pointer rounded-full px-3 py-1 text-[10px] font-semibold tracking-wider"
            >
              RESET TOKENS
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
