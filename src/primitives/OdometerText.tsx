import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DIGIT_SPRING, FONT_STACK } from "./physics";

export interface OdometerValueProps {
  /** Formatted string or number to render with independent rolling character slots. */
  value: string | number;
  /** Direction of change: +1 rolls upward, -1 rolls downward. Auto-inferred if omitted. */
  direction?: 1 | -1;
  /** Font size in px. Defaults to 18. */
  fontSize?: number;
  /** Slot height in px. Defaults to 26. */
  slotHeight?: number;
  /** Width per character slot in px (or CSS string). Defaults to "11.5px". */
  charWidth?: number | string;
  /** Additional classes for the container. */
  className?: string;
}

const DIGIT_MASK_STYLE: React.CSSProperties = {
  maskImage:
    "linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
  WebkitMaskImage:
    "linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)",
};

const slotVariants = {
  enter: (direction: number) => ({
    y: `${direction * 100}%`,
    opacity: 0,
    filter: "blur(2px)",
  }),
  center: {
    y: "0%",
    opacity: 1,
    filter: "blur(0px)",
  },
  exit: (direction: number) => ({
    y: `${-direction * 100}%`,
    opacity: 0,
    filter: "blur(2px)",
  }),
};

interface CharacterSlotProps {
  char: string;
  direction: 1 | -1;
  slotHeight: number;
  charWidth: number | string;
}

const CharacterSlot = React.memo(function CharacterSlot({
  char,
  direction,
  slotHeight,
  charWidth,
}: CharacterSlotProps) {
  const isNarrowPunctuation = char === ":" || char === "." || char === " " || char === "/";
  const isWideGlyph = char === "W" || char === "M" || char === "w" || char === "m";
  const resolvedWidth = isNarrowPunctuation
    ? "0.42em"
    : isWideGlyph
    ? "0.88em"
    : charWidth;

  return (
    <span
      className="relative inline-flex items-center justify-center overflow-hidden"
      style={{
        height: slotHeight,
        width: resolvedWidth,
        ...DIGIT_MASK_STYLE,
      }}
    >
      <AnimatePresence initial={false} custom={direction}>
        <motion.span
          key={char}
          custom={direction}
          variants={slotVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={DIGIT_SPRING}
          className="absolute inset-0 flex items-center justify-center leading-none will-change-transform"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
});

/**
 * Independent rolling odometer text readout.
 * Unchanged characters remain stationary while changed characters roll vertically
 * with direction-aware spring physics and transient motion blur.
 */
export function OdometerValue({
  value,
  direction: explicitDirection,
  fontSize = 18,
  slotHeight = 26,
  charWidth = "0.64em",
  className = "",
}: OdometerValueProps) {
  const text = String(value);
  const prevTextRef = useRef(text);
  const inferredDirRef = useRef<1 | -1>(1);

  if (explicitDirection === undefined && text !== prevTextRef.current) {
    const prevNum = Number(prevTextRef.current.replace(/[^0-9.-]/g, ""));
    const nextNum = Number(text.replace(/[^0-9.-]/g, ""));
    if (!Number.isNaN(prevNum) && !Number.isNaN(nextNum) && prevNum !== nextNum) {
      inferredDirRef.current = nextNum > prevNum ? 1 : -1;
    } else {
      inferredDirRef.current = text > prevTextRef.current ? 1 : -1;
    }
  }

  useEffect(() => {
    prevTextRef.current = text;
  }, [text]);

  const direction = explicitDirection ?? inferredDirRef.current;
  const chars = text.split("");

  return (
    <span
      className={`inline-flex items-center justify-center font-semibold select-none ${className}`}
      style={{
        fontFamily: FONT_STACK,
        fontSize,
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1,
      }}
    >
      {chars.map((char, idx) => (
        <CharacterSlot
          key={`${chars.length}-${idx}`}
          char={char}
          direction={direction}
          slotHeight={slotHeight}
          charWidth={charWidth}
        />
      ))}
    </span>
  );
}

export const OdometerText = OdometerValue;
