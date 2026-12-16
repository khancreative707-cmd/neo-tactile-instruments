import React from "react";
import { motion, type MotionValue } from "framer-motion";
import { COLORS } from "./physics";

export interface GaussianTickProps {
  /** Width/thickness of the tick bar in px. Defaults to 4.5. */
  thickness?: number;
  /** Maximum length of the tick bar in px. */
  maxLength?: number;
  /** Horizontal or vertical orientation. Defaults to 'vertical'. */
  orientation?: "vertical" | "horizontal";
  /** Scale along the length axis (static or MotionValue). */
  scale?: number | MotionValue<number>;
  /** Opacity (static or MotionValue). */
  opacity?: number | MotionValue<number>;
  /** Background color (static or MotionValue). */
  color?: string | MotionValue<string>;
  /** Transform origin. Defaults to 'bottom center'. */
  transformOrigin?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Machined capsule tick primitive with border-radius: 9999px and GPU-only
 * scale/opacity/transform support.
 */
export const GaussianTick = React.forwardRef<HTMLDivElement, GaussianTickProps>(
  function GaussianTick(
    {
      thickness = 4.5,
      maxLength = 50,
      orientation = "vertical",
      scale = 1,
      opacity = 1,
      color = COLORS.tick,
      transformOrigin = "bottom center",
      className = "",
      style,
    },
    ref
  ) {
    const isVertical = orientation === "vertical";

    return (
      <motion.div
        ref={ref}
        aria-hidden="true"
        className={className}
        style={{
          width: isVertical ? thickness : maxLength,
          height: isVertical ? maxLength : thickness,
          borderRadius: 9999,
          backgroundColor: color as unknown as string,
          transformOrigin,
          ...(isVertical ? { scaleY: scale } : { scaleX: scale }),
          opacity: opacity as unknown as number,
          willChange: "transform, opacity",
          ...style,
        }}
      />
    );
  }
);
