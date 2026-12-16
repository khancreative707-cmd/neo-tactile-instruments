import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

export interface SpringParams {
  stiffness: number;
  damping: number;
  mass: number;
}

export type PresetName = "DEFAULT" | "TIGHT" | "DRIFT" | "BOUNCE";

export const SPRING_PRESETS: Record<PresetName, SpringParams> = {
  DEFAULT: { stiffness: 340, damping: 32, mass: 0.8 },
  TIGHT: { stiffness: 520, damping: 38, mass: 0.6 },
  DRIFT: { stiffness: 180, damping: 20, mass: 1.2 },
  BOUNCE: { stiffness: 380, damping: 14, mass: 0.9 },
};

interface LabContextValue {
  patchEnabled: boolean;
  setPatchEnabled: (v: boolean) => void;
  spring: SpringParams;
  setSpring: (s: SpringParams) => void;
  preset: PresetName;
  applyPreset: (p: PresetName) => void;
  curveOverlay: boolean;
  setCurveOverlay: (v: boolean) => void;
  telemetryEnabled: boolean;
  setTelemetryEnabled: (v: boolean) => void;
  velocityRef: React.MutableRefObject<number>;
  reportVelocity: (v: number) => void;
}

const LabContext = createContext<LabContextValue>({
  patchEnabled: false,
  setPatchEnabled: () => {},
  spring: SPRING_PRESETS.DEFAULT,
  setSpring: () => {},
  preset: "DEFAULT",
  applyPreset: () => {},
  curveOverlay: false,
  setCurveOverlay: () => {},
  telemetryEnabled: false,
  setTelemetryEnabled: () => {},
  velocityRef: { current: 0 },
  reportVelocity: () => {},
});

export function TactileLabProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [patchEnabled, setPatchEnabled] = useState(false);
  const [spring, setSpring] = useState<SpringParams>(SPRING_PRESETS.DEFAULT);
  const [preset, setPreset] = useState<PresetName>("DEFAULT");
  const [curveOverlay, setCurveOverlay] = useState(false);
  const [telemetryEnabled, setTelemetryEnabled] = useState(false);
  const velocityRef = useRef(0);

  const applyPreset = useCallback((p: PresetName) => {
    setPreset(p);
    setSpring(SPRING_PRESETS[p]);
    setPatchEnabled(p !== "DEFAULT");
  }, []);

  const reportVelocity = useCallback((v: number) => {
    velocityRef.current = v;
  }, []);

  const value = useMemo<LabContextValue>(
    () => ({
      patchEnabled,
      setPatchEnabled,
      spring,
      setSpring,
      preset,
      applyPreset,
      curveOverlay,
      setCurveOverlay,
      telemetryEnabled,
      setTelemetryEnabled,
      velocityRef,
      reportVelocity,
    }),
    [
      applyPreset,
      curveOverlay,
      patchEnabled,
      preset,
      reportVelocity,
      spring,
      telemetryEnabled,
    ]
  );

  return React.createElement(LabContext.Provider, { value }, children);
}

export function useTactileLab() {
  return useContext(LabContext);
}
