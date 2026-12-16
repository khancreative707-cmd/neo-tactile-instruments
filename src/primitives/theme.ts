import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "light" | "dark";

export interface ThemeTokens {
  mode: ThemeMode;
  bgCanvas: string;
  bgStage: string;
  bgStageTranslucent: string;
  bgWell: string;
  hairline: string;
  hardwareBg: string;
  hardwareInk: string;
  tickIdle: string;
  tickActive: string;
  inkPrimary: string;
  inkMuted: string;
  hardwareShadow: string;
  pressShadow: string;
  wellHighlight: string;
  tickIdleRgb: readonly [number, number, number];
  tickMidRgb: readonly [number, number, number];
  tickActiveRgb: readonly [number, number, number];
}

export const LIGHT_TOKENS: ThemeTokens = {
  mode: "light",
  bgCanvas: "#FFFFFF",
  bgStage: "#FAFAFB",
  bgStageTranslucent: "rgba(250, 250, 251, 0.78)",
  bgWell: "#F2F2F5",
  hairline: "rgba(10, 10, 10, 0.06)",
  hardwareBg: "#0A0A0A",
  hardwareInk: "#FFFFFF",
  tickIdle: "#CFCFCF",
  tickActive: "#0A0A0A",
  inkPrimary: "#0A0A0A",
  inkMuted: "#8E8E93",
  hardwareShadow: "drop-shadow(3px 5px 6px rgba(0, 0, 0, 0.14))",
  pressShadow: "drop-shadow(1px 2px 3px rgba(0, 0, 0, 0.16))",
  wellHighlight: "none",
  tickIdleRgb: [207, 207, 207],
  tickMidRgb: [142, 142, 147],
  tickActiveRgb: [10, 10, 10],
};

export const DARK_TOKENS: ThemeTokens = {
  mode: "dark",
  bgCanvas: "#09090B",
  bgStage: "#111114",
  bgStageTranslucent: "rgba(17, 17, 20, 0.8)",
  bgWell: "#1B1B20",
  hairline: "rgba(255, 255, 255, 0.07)",
  hardwareBg: "#F4F4F6",
  hardwareInk: "#09090B",
  tickIdle: "#32323A",
  tickActive: "#F4F4F6",
  inkPrimary: "#F4F4F6",
  inkMuted: "#71717A",
  hardwareShadow: "drop-shadow(0px 8px 16px rgba(0, 0, 0, 0.72))",
  pressShadow: "drop-shadow(0px 3px 6px rgba(0, 0, 0, 0.8))",
  wellHighlight: "inset 0 1px 0 rgba(255, 255, 255, 0.06)",
  tickIdleRgb: [50, 50, 58],
  tickMidRgb: [113, 113, 122],
  tickActiveRgb: [244, 244, 246],
};

export interface TokenOverrides {
  /** Optional hue (0-360) tinting hardware pills & active ticks, or null for monochrome. */
  accentHue: number | null;
  /** Shadow intensity multiplier (0.2 to 2.0). */
  shadowDepth: number;
  /** Tick contrast boost (0.5 to 1.5). */
  tickContrast: number;
}

const DEFAULT_OVERRIDES: TokenOverrides = {
  accentHue: null,
  shadowDepth: 1,
  tickContrast: 1,
};

const STORAGE_KEY = "neo-tactile-theme";

function hslToRgbTuple(h: number, s: number, l: number): [number, number, number] {
  const s1 = s / 100;
  const l1 = l / 100;
  const a = s1 * Math.min(l1, 1 - l1);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l1 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c);
  };
  return [f(0), f(8), f(4)];
}

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const hash = window.location.hash;
    if (hash.includes("theme=dark")) return "dark";
    if (hash.includes("theme=light")) return "light";
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // ignore
  }
  return "light";
}

interface ThemeContextValue {
  mode: ThemeMode;
  tokens: ThemeTokens;
  overrides: TokenOverrides;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setOverrides: React.Dispatch<React.SetStateAction<TokenOverrides>>;
  resetOverrides: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  tokens: LIGHT_TOKENS,
  overrides: DEFAULT_OVERRIDES,
  setMode: () => {},
  toggleTheme: () => {},
  setOverrides: () => {},
  resetOverrides: () => {},
});

export function TactileThemeProvider({
  children,
  defaultMode,
}: {
  children: React.ReactNode;
  defaultMode?: ThemeMode;
}) {
  const [mode, setModeState] = useState<ThemeMode>(
    () => defaultMode ?? getInitialTheme()
  );
  const [overrides, setOverrides] = useState<TokenOverrides>(DEFAULT_OVERRIDES);

  const tokens = useMemo<ThemeTokens>(() => {
    const base = mode === "dark" ? DARK_TOKENS : LIGHT_TOKENS;
    const hasHue = overrides.accentHue !== null;
    const hwRgb: [number, number, number] = hasHue
      ? hslToRgbTuple(
          overrides.accentHue!,
          mode === "dark" ? 78 : 72,
          mode === "dark" ? 64 : 44
        )
      : [...base.tickActiveRgb];
    const hwHex = hasHue
      ? `rgb(${hwRgb[0]}, ${hwRgb[1]}, ${hwRgb[2]})`
      : base.hardwareBg;

    const shadowAlpha =
      (mode === "dark" ? 0.72 : 0.14) * overrides.shadowDepth;
    const shadowBlur = (mode === "dark" ? 16 : 6) * overrides.shadowDepth;
    const hardwareShadow =
      mode === "dark"
        ? `drop-shadow(0px ${(8 * overrides.shadowDepth).toFixed(
            1
          )}px ${shadowBlur.toFixed(1)}px rgba(0, 0, 0, ${Math.min(
            0.95,
            shadowAlpha
          ).toFixed(2)}))`
        : `drop-shadow(3px ${(5 * overrides.shadowDepth).toFixed(
            1
          )}px ${shadowBlur.toFixed(1)}px rgba(0, 0, 0, ${Math.min(
            0.45,
            shadowAlpha
          ).toFixed(2)}))`;

    const c = overrides.tickContrast;
    const idleRgb: [number, number, number] =
      mode === "dark"
        ? [
            Math.min(130, Math.round(50 * c)),
            Math.min(130, Math.round(50 * c)),
            Math.min(140, Math.round(58 * c)),
          ]
        : [
            Math.max(90, Math.min(235, Math.round(255 - (255 - 207) * c))),
            Math.max(90, Math.min(235, Math.round(255 - (255 - 207) * c))),
            Math.max(90, Math.min(235, Math.round(255 - (255 - 207) * c))),
          ];

    return {
      ...base,
      hardwareBg: hwHex,
      hardwareInk: hasHue && mode === "dark" ? "#09090B" : hasHue ? "#FFFFFF" : base.hardwareInk,
      tickActive: hwHex,
      tickIdle: `rgb(${idleRgb[0]}, ${idleRgb[1]}, ${idleRgb[2]})`,
      tickIdleRgb: idleRgb,
      tickActiveRgb: hwRgb,
      hardwareShadow,
    };
  }, [mode, overrides]);

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.setAttribute("data-theme", mode);
    root.style.colorScheme = mode;
    root.style.setProperty("--hardware-bg", tokens.hardwareBg);
    root.style.setProperty("--hardware-ink", tokens.hardwareInk);
    root.style.setProperty("--tick-active", tokens.tickActive);
    root.style.setProperty("--tick-idle", tokens.tickIdle);
    root.style.setProperty("--hardware-shadow", tokens.hardwareShadow);
  }, [mode, tokens]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => setModeState(next), []);
  const toggleTheme = useCallback(
    () => setModeState((prev) => (prev === "light" ? "dark" : "light")),
    []
  );
  const resetOverrides = useCallback(() => setOverrides(DEFAULT_OVERRIDES), []);

  return React.createElement(
    ThemeContext.Provider,
    {
      value: {
        mode,
        tokens,
        overrides,
        setMode,
        toggleTheme,
        setOverrides,
        resetOverrides,
      },
    },
    children
  );
}

export function useThemeTokens(): ThemeContextValue {
  return useContext(ThemeContext);
}
