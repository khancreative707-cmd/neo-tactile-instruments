import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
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
  // RGB tuples for 120fps imperative canvas / tick color interpolation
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
  bgStageTranslucent: "rgba(17, 17, 20, 0.78)",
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

const STORAGE_KEY = "neo-tactile-theme";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // ignore storage access issues
  }
  return "light";
}

interface ThemeContextValue {
  mode: ThemeMode;
  tokens: ThemeTokens;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  tokens: LIGHT_TOKENS,
  setMode: () => {},
  toggleTheme: () => {},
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

  const tokens = mode === "dark" ? DARK_TOKENS : LIGHT_TOKENS;

  useLayoutEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", mode);
      document.documentElement.style.colorScheme = mode;
    }
  }, [mode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage access issues
    }
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  return React.createElement(
    ThemeContext.Provider,
    { value: { mode, tokens, setMode, toggleTheme } },
    children
  );
}

export function useThemeTokens(): ThemeContextValue {
  return useContext(ThemeContext);
}
