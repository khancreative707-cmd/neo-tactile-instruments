import React, { useId, useState } from "react";
import { motion } from "framer-motion";
import {
  COLORS,
  DETENT_SPRING,
  FOCUS_RING_CLASS,
  FONT_STACK,
  UNIFIED_SHADOW,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";
import { useTactileLab } from "../primitives/lab";

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: string;
}

export interface MagneticSegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  defaultValue?: T;
  value?: T;
  onChange?: (value: T) => void;
  className?: string;
}

/**
 * 04 / SEGMENTED CONTROL
 * Soft recessed #F4F4F6 capsule with subtle #CFCFCF micro-ticks between options
 * and a floating matte-obsidian capsule that glides via layoutId spring physics.
 */
export function MagneticSegmentedControl<T extends string = string>({
  options,
  defaultValue,
  value: controlledValue,
  onChange,
  className = "",
}: MagneticSegmentedControlProps<T>) {
  const layoutId = useId();
  const [internalVal, setInternalVal] = useState<T>(
    defaultValue ?? options[0]?.value
  );
  const [flightKey, setFlightKey] = useState(0);
  const activeValue = controlledValue !== undefined ? controlledValue : internalVal;
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === activeValue)
  );
  const { playClick } = useTactileSound();
  const { patchEnabled, spring } = useTactileLab();
  const activeSpring = patchEnabled
    ? { type: "spring" as const, ...spring }
    : DETENT_SPRING;

  const select = (next: T) => {
    if (next === activeValue) return;
    if (controlledValue === undefined) setInternalVal(next);
    setFlightKey((k) => k + 1);
    playClick(1);
    onChange?.(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = options[(activeIdx + 1) % options.length];
      if (next) select(next.value);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = options[(activeIdx - 1 + options.length) % options.length];
      if (prev) select(prev.value);
    }
  };

  return (
    <div
      role="radiogroup"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      style={{
        backgroundColor: COLORS.well,
        boxShadow: COLORS.wellHighlight,
        padding: 5,
        fontFamily: FONT_STACK,
      }}
      className={[
        "relative inline-flex items-center rounded-full select-none outline-none",
        `${FOCUS_RING_CLASS} focus-visible:ring-offset-4`,
        className,
      ].join(" ")}
    >
      {options.map((opt, idx) => {
        const isActive = opt.value === activeValue;
        const hideDivider =
          idx === 0 || idx === activeIdx || idx - 1 === activeIdx;

        return (
          <React.Fragment key={opt.value}>
            {idx > 0 && (
              <div
                aria-hidden="true"
                style={{
                  width: 3,
                  height: 12,
                  borderRadius: 9999,
                  backgroundColor: COLORS.tick,
                  opacity: hideDivider ? 0 : 0.75,
                  transition: "opacity 160ms ease",
                }}
                className="mx-0.5 shrink-0"
              />
            )}
            <motion.button
              type="button"
              role="radio"
              aria-checked={isActive}
              whileTap={{ scale: 0.96 }}
              onClick={() => select(opt.value)}
              className="relative z-10 cursor-pointer rounded-full px-4 py-2 text-[13px] font-semibold tracking-tight outline-none"
            >
              {isActive && (
                <motion.div
                  layoutId={`seg-pill-${layoutId}`}
                  transition={activeSpring}
                  style={{
                    backgroundColor: COLORS.obsidian,
                    filter: UNIFIED_SHADOW,
                  }}
                  className="absolute inset-0 -z-10 rounded-full overflow-hidden"
                >
                  {/* Mid-flight horizontal stretch pulse */}
                  <motion.div
                    key={flightKey}
                    initial={{ scaleX: 1, scaleY: 1 }}
                    animate={{ scaleX: [1, 1.08, 1], scaleY: [1, 0.93, 1] }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full rounded-full"
                    style={{ backgroundColor: COLORS.obsidian }}
                  />
                </motion.div>
              )}
              <span
                className="relative z-10 transition-colors duration-150"
                style={{ color: isActive ? COLORS.white : COLORS.muted }}
              >
                {opt.label}
              </span>
            </motion.button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
