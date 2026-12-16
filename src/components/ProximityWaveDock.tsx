import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  COLORS,
  FONT_STACK,
  PRESS_SPRING,
  UNIFIED_SHADOW,
} from "../primitives/physics";
import { useTactileSound } from "../primitives/sound";

export interface DockActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

const DEFAULT_ITEMS: DockActionItem[] = [
  {
    id: "wave",
    label: "WAVE",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 12h3l2.5-6 4 12 3-8 2.5 2H21" />
      </svg>
    ),
  },
  {
    id: "dial",
    label: "DIAL",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="8" />
        <line x1="12" y1="12" x2="15.5" y2="8.5" />
      </svg>
    ),
  },
  {
    id: "tune",
    label: "TUNE",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <line x1="6" y1="5" x2="6" y2="19" />
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="18" y1="5" x2="18" y2="19" />
        <circle cx="6" cy="10" r="2" fill="currentColor" />
        <circle cx="12" cy="15" r="2" fill="currentColor" />
        <circle cx="18" cy="9" r="2" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "pulse",
    label: "PULSE",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <line x1="5" y1="10" x2="5" y2="14" />
        <line x1="9.5" y1="6" x2="9.5" y2="18" />
        <line x1="14" y1="4" x2="14" y2="20" />
        <line x1="18.5" y1="8" x2="18.5" y2="16" />
      </svg>
    ),
  },
  {
    id: "sync",
    label: "SYNC",
    icon: (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 11a8 8 0 0 0-14.5-4.5" />
        <polyline points="5 3 5 7 9 7" />
        <path d="M4 13a8 8 0 0 0 14.5 4.5" />
        <polyline points="19 21 19 17 15 17" />
      </svg>
    ),
  },
];

interface DockButtonProps {
  item: DockActionItem;
  isActive: boolean;
  isHovered: boolean;
  mouseX: MotionValue<number>;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}

function DockButton({
  item,
  isActive,
  isHovered,
  mouseX,
  onHoverChange,
  onSelect,
}: DockButtonProps) {
  const ref = useRef<HTMLButtonElement | null>(null);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds || val === Infinity) return 200;
    return val - (bounds.left + bounds.width / 2);
  });

  // Gaussian lift & magnification wave
  const rawScale = useTransform(distance, (d) => {
    const f = Math.exp(-(d * d) / (2 * 52 * 52));
    return 1 + 0.22 * f;
  });
  const rawY = useTransform(distance, (d) => {
    const f = Math.exp(-(d * d) / (2 * 52 * 52));
    return -9 * f;
  });

  const scale = useSpring(rawScale, { stiffness: 420, damping: 28, mass: 0.5 });
  const y = useSpring(rawY, { stiffness: 420, damping: 28, mass: 0.5 });

  return (
    <div className="relative flex flex-col items-center">
      {/* Floating Tooltip Pill */}
      <AnimatePresence>
        {isHovered && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.9 }}
            animate={{ opacity: 1, y: -6, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            transition={{ type: "spring", stiffness: 520, damping: 30, mass: 0.5 }}
            style={{
              backgroundColor: COLORS.obsidian,
              color: COLORS.hardwareInk,
              filter: UNIFIED_SHADOW,
              fontFamily: FONT_STACK,
            }}
            className="pointer-events-none absolute -top-9 z-30 rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-widest"
          >
            {item.label}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        ref={ref}
        type="button"
        aria-label={item.label}
        aria-pressed={isActive}
        onClick={onSelect}
        onPointerEnter={() => onHoverChange(true)}
        onPointerLeave={() => onHoverChange(false)}
        whileTap={{ scale: 0.94 }}
        transition={PRESS_SPRING}
        style={{
          scale,
          y,
          width: 44,
          height: 44,
          backgroundColor: isActive ? COLORS.obsidian : COLORS.well,
          color: isActive ? COLORS.white : COLORS.obsidian,
          boxShadow: isActive ? "none" : COLORS.wellHighlight,
          filter: isActive ? UNIFIED_SHADOW : "none",
          willChange: "transform",
        }}
        className="flex cursor-pointer items-center justify-center rounded-full outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-black/20"
      >
        {item.icon}
      </motion.button>
    </div>
  );
}

export interface ProximityWaveDockProps {
  items?: DockActionItem[];
  defaultActiveId?: string;
  onSelect?: (id: string) => void;
}

/**
 * 07 / PROXIMITY DOCK
 * Horizontal array of capsule icon buttons separated by faint #CFCFCF micro-ticks.
 * Pointer motion drives a continuous Gaussian wave of upward lift & scale.
 */
export function ProximityWaveDock({
  items = DEFAULT_ITEMS,
  defaultActiveId = "dial",
  onSelect,
}: ProximityWaveDockProps) {
  const [activeId, setActiveId] = useState(defaultActiveId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const mouseX = useMotionValue(Infinity);
  const { playClick } = useTactileSound();

  return (
    <div
      onPointerMove={(e) => mouseX.set(e.clientX)}
      onPointerLeave={() => {
        mouseX.set(Infinity);
        setHoveredId(null);
      }}
      className="relative flex h-20 items-center justify-center gap-2.5 px-3 select-none"
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.id}>
          {idx > 0 && (
            <div
              aria-hidden="true"
              style={{
                width: 3,
                height: 12,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                opacity: 0.65,
              }}
            />
          )}
          <DockButton
            item={item}
            isActive={activeId === item.id}
            isHovered={hoveredId === item.id}
            mouseX={mouseX}
            onHoverChange={(h) => setHoveredId(h ? item.id : null)}
            onSelect={() => {
              setActiveId(item.id);
              playClick(1);
              onSelect?.(item.id);
            }}
          />
        </React.Fragment>
      ))}
    </div>
  );
}
