import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  COLORS,
  DETENT_SPRING,
  FOCUS_RING_CLASS,
  FONT_STACK,
  PRESS_SPRING,
  UNIFIED_SHADOW,
} from "./primitives/physics";
import {
  SOUND_VOICES,
  TactileSoundProvider,
  useTactileSound,
} from "./primitives/sound";
import { TactileThemeProvider, useThemeTokens } from "./primitives/theme";
import {
  TactileLabProvider,
  useTactileLab,
  type PresetName,
} from "./primitives/lab";
import { OdometerValue } from "./primitives/OdometerText";
import {
  CommandPaletteModal,
  FocusStageModal,
  HeroWaveDivider,
  ScrollProgressRuler,
  TelemetryHudPill,
  TokenWorkbenchDrawer,
  type FocusInstrument,
} from "./exhibition/ExhibitionPrimitives";

// Core 01–10
import { LinearRulerPicker } from "./components/LinearRulerPicker";
import { RotaryDialKnob } from "./components/RotaryDialKnob";
import {
  DualIntervalSlider,
  ElasticRangeSlider,
} from "./components/ElasticRangeSlider";
import { MagneticSegmentedControl } from "./components/MagneticSegmentedControl";
import {
  DetentRocker,
  TactileSwitch,
} from "./components/TactileSwitchAndRocker";
import { ScrubbableStepper } from "./components/ScrubbableStepper";
import { ProximityWaveDock } from "./components/ProximityWaveDock";
import { InertialDrumPicker } from "./components/InertialDrumPicker";
import {
  HoldToConfirmPill,
  TactileActionPill,
} from "./components/TactileTriggers";
import { WaveTimelineScrubber } from "./components/WaveTimelineScrubber";

// Suite A: Spatial, 2D & Optical Instruments (11–16)
import {
  BezierCurveSculptor,
  CompassAzimuthTape,
  CornerRadiusMorpher,
  DualBarrelLensRing,
  GravityFieldPad,
  VirtualSpiritLevel,
} from "./suites/suiteA_Spatial";

// Suite B: Time, Calendar & Chronometry (17–21)
import {
  HybridChronograph,
  PerpetualDateRibbon,
  RadialSleepArc,
  WindUpCountdownDial,
  WorldMeridianScrubber,
} from "./suites/suiteB_Time";

// Suite C: Color, Light & Optical Perception (22–26)
import {
  BipolarExposureBar,
  KelvinTempDial,
  OpticalLoupeInspector,
  PatternDitherSwitcher,
  PerceptualHueRuler,
} from "./suites/suiteC_Color";

// Suite D: Data Viz, Audio & Creative Studio (27–32)
import {
  CoupledParametricEQ,
  InertialScratchPlatter,
  InteractiveSparklineLoupe,
  LiveSpringTuner,
  PeakHoldGainMeter,
  TactileBarChart,
} from "./suites/suiteD_Studio";

// Suite E: Navigation, Forms & Kinetic Micro-Interactions (33–38)
import {
  CenterFocusTagCarousel,
  ElasticPullToRefresh,
  MagneticOtpStrip,
  PrecisionRatingRuler,
  RadialSpeedDialFab,
  WorkflowMilestoneRuler,
} from "./suites/suiteE_UI";

type SuiteFilter =
  | "ALL"
  | "CORE"
  | "SPATIAL"
  | "TIME"
  | "COLOR"
  | "STUDIO"
  | "UI";

const SUITE_TABS: { id: SuiteFilter; label: string }[] = [
  { id: "ALL", label: "ALL" },
  { id: "CORE", label: "CORE" },
  { id: "SPATIAL", label: "SPATIAL" },
  { id: "TIME", label: "TIME" },
  { id: "COLOR", label: "COLOR" },
  { id: "STUDIO", label: "STUDIO" },
  { id: "UI", label: "UI" },
];

interface InstrumentEntry extends FocusInstrument {
  suite: Exclude<SuiteFilter, "ALL">;
  wide?: boolean;
  keywords: string;
}

const INSTRUMENTS: InstrumentEntry[] = [
  // CORE (01–10)
  {
    num: "01",
    title: "LINEAR RULER",
    suite: "CORE",
    suiteLabel: "CORE",
    wide: true,
    hint: "Drag, flick, wheel, or arrow keys",
    keywords: "ruler dial picker scrub odometer",
    snippet: `<LinearRulerPicker\n  min={1}\n  max={50}\n  defaultValue={1}\n  onChange={(v) => console.log(v)}\n/>`,
    render: (k) => (
      <LinearRulerPicker key={k} min={1} max={50} defaultValue={1} />
    ),
  },
  {
    num: "02",
    title: "ROTARY DIAL",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Orbit around ring or drag vertically",
    keywords: "knob rotary radial angle dial",
    snippet: `<RotaryDialKnob\n  min={0}\n  max={99}\n  defaultValue={28}\n  onChange={(v) => console.log(v)}\n/>`,
    render: (k) => (
      <RotaryDialKnob key={k} min={0} max={99} defaultValue={28} />
    ),
  },
  {
    num: "03",
    title: "ELASTIC RANGE",
    suite: "CORE",
    suiteLabel: "CORE",
    wide: true,
    hint: "Drag single or dual thumbs across ticks",
    keywords: "slider range dual interval thumb",
    snippet: `<ElasticRangeSlider min={0} max={100} defaultValue={42} />\n<DualIntervalSlider min={0} max={100} minGap={18} defaultRange={[22, 74]} />`,
    render: (k) => (
      <div key={k} className="flex flex-col items-center gap-6">
        <ElasticRangeSlider min={0} max={100} defaultValue={42} />
        <DualIntervalSlider
          min={0}
          max={100}
          minGap={18}
          defaultRange={[22, 74]}
        />
      </div>
    ),
  },
  {
    num: "04",
    title: "SEGMENTED CONTROL",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Click options or press left / right",
    keywords: "tabs pill segmented switcher",
    snippet: `<MagneticSegmentedControl\n  defaultValue="LINEAR"\n  options={[\n    { value: "LINEAR", label: "LINEAR" },\n    { value: "EXP", label: "EXP" },\n    { value: "LOG", label: "LOG" },\n    { value: "STEP", label: "STEP" },\n  ]}\n/>`,
    render: (k) => (
      <MagneticSegmentedControl
        key={k}
        defaultValue="LINEAR"
        options={[
          { value: "LINEAR", label: "LINEAR" },
          { value: "EXP", label: "EXP" },
          { value: "LOG", label: "LOG" },
          { value: "STEP", label: "STEP" },
        ]}
      />
    ),
  },
  {
    num: "05",
    title: "SWITCH & ROCKER",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Click or drag across magnetic detents",
    keywords: "toggle switch rocker 3-way",
    snippet: `<TactileSwitch defaultChecked={true} />\n<DetentRocker defaultValue="MID" />`,
    render: (k) => (
      <div key={k} className="flex flex-wrap items-center justify-center gap-6">
        <TactileSwitch defaultChecked={true} />
        <DetentRocker defaultValue="MID" />
      </div>
    ),
  },
  {
    num: "06",
    title: "SCRUBBABLE STEPPER",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Click -/+ to step or drag horizontally",
    keywords: "stepper counter scrub plus minus",
    snippet: `<ScrubbableStepper min={0} max={99} defaultValue={12} />`,
    render: (k) => (
      <ScrubbableStepper key={k} min={0} max={99} defaultValue={12} />
    ),
  },
  {
    num: "07",
    title: "PROXIMITY DOCK",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Sweep cursor across dock to lift",
    keywords: "dock action bar hover proximity",
    snippet: `<ProximityWaveDock defaultActiveId="dial" />`,
    render: (k) => <ProximityWaveDock key={k} defaultActiveId="dial" />,
  },
  {
    num: "08",
    title: "DRUM PICKER",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Drag or scroll vertically",
    keywords: "drum wheel vertical selector",
    snippet: `<InertialDrumPicker min={0} max={59} defaultValue={24} />`,
    render: (k) => (
      <InertialDrumPicker key={k} min={0} max={59} defaultValue={24} />
    ),
  },
  {
    num: "09",
    title: "TACTILE TRIGGERS",
    suite: "CORE",
    suiteLabel: "CORE",
    hint: "Tap pill or press & hold to arm",
    keywords: "button trigger hold confirm action",
    snippet: `<TactileActionPill label="CALIBRATE" />\n<HoldToConfirmPill idleLabel="HOLD TO ARM" doneLabel="DONE" />`,
    render: (k) => (
      <div key={k} className="flex flex-wrap items-start justify-center gap-6">
        <TactileActionPill label="CALIBRATE" />
        <HoldToConfirmPill idleLabel="HOLD TO ARM" doneLabel="DONE" />
      </div>
    ),
  },
  {
    num: "10",
    title: "WAVE TIMELINE",
    suite: "CORE",
    suiteLabel: "CORE",
    wide: true,
    hint: "Press play or scrub waveform needle",
    keywords: "audio timeline wave scrub playhead",
    snippet: `<WaveTimelineScrubber durationSeconds={90} defaultTime={34} />`,
    render: (k) => (
      <WaveTimelineScrubber key={k} durationSeconds={90} defaultTime={34} />
    ),
  },

  // SUITE A: SPATIAL (11–16)
  {
    num: "11",
    title: "2D GRAVITY PAD",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    hint: "Drag or flick puck across 2D matrix",
    keywords: "xy pad gravity 2d matrix coordinate",
    snippet: `<GravityFieldPad />`,
    render: (k) => <GravityFieldPad key={k} />,
  },
  {
    num: "12",
    title: "BEZIER SCULPTOR",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    hint: "Drag handles 1 & 2, then test curve",
    keywords: "bezier spline easing curve animation",
    snippet: `<BezierCurveSculptor />`,
    render: (k) => <BezierCurveSculptor key={k} />,
  },
  {
    num: "13",
    title: "COMPASS AZIMUTH",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    wide: true,
    hint: "Infinite wrap-around drag 000°–359°",
    keywords: "compass azimuth degree aviation wrap",
    snippet: `<CompassAzimuthTape />`,
    render: (k) => <CompassAzimuthTape key={k} />,
  },
  {
    num: "14",
    title: "CAMERA LENS RING",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    hint: "Scrub focal length & aperture bars",
    keywords: "camera lens focal aperture dof bokeh",
    snippet: `<DualBarrelLensRing />`,
    render: (k) => <DualBarrelLensRing key={k} />,
  },
  {
    num: "15",
    title: "SPIRIT LEVEL",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    hint: "Drag bubble off-axis or enable GYRO",
    keywords: "gyro level horizon tilt bubble",
    snippet: `<VirtualSpiritLevel />`,
    render: (k) => <VirtualSpiritLevel key={k} />,
  },
  {
    num: "16",
    title: "CORNER MORPHER",
    suite: "SPATIAL",
    suiteLabel: "SPATIAL",
    hint: "Drag corner handle to morph radius",
    keywords: "corner radius frame morpher",
    snippet: `<CornerRadiusMorpher />`,
    render: (k) => <CornerRadiusMorpher key={k} />,
  },

  // SUITE B: TIME (17–21)
  {
    num: "17",
    title: "CHRONOGRAPH",
    suite: "TIME",
    suiteLabel: "TIME",
    hint: "Start 60fps sweep needle & capture laps",
    keywords: "stopwatch chronograph timer clock",
    snippet: `<HybridChronograph />`,
    render: (k) => <HybridChronograph key={k} />,
  },
  {
    num: "18",
    title: "DATE RIBBON",
    suite: "TIME",
    suiteLabel: "TIME",
    wide: true,
    hint: "Scrub calendar days & month markers",
    keywords: "calendar date ribbon day month",
    snippet: `<PerpetualDateRibbon />`,
    render: (k) => <PerpetualDateRibbon key={k} />,
  },
  {
    num: "19",
    title: "24H SLEEP ARC",
    suite: "TIME",
    suiteLabel: "TIME",
    hint: "Drag endpoints or rotate sleep arc",
    keywords: "sleep clock arc 24h schedule",
    snippet: `<RadialSleepArc />`,
    render: (k) => <RadialSleepArc key={k} />,
  },
  {
    num: "20",
    title: "WIND-UP TIMER",
    suite: "TIME",
    suiteLabel: "TIME",
    hint: "Wind clockwise and release to count",
    keywords: "countdown wind timer dial",
    snippet: `<WindUpCountdownDial />`,
    render: (k) => <WindUpCountdownDial key={k} />,
  },
  {
    num: "21",
    title: "WORLD MERIDIAN",
    suite: "TIME",
    suiteLabel: "TIME",
    wide: true,
    hint: "Pick city and scrub daylight horizon",
    keywords: "timezone world clock meridian city",
    snippet: `<WorldMeridianScrubber />`,
    render: (k) => <WorldMeridianScrubber key={k} />,
  },

  // SUITE C: COLOR (22–26)
  {
    num: "22",
    title: "SPECTRUM HUE",
    suite: "COLOR",
    suiteLabel: "COLOR",
    wide: true,
    hint: "Scrub perceptual spectrum (tints Patchbay)",
    keywords: "hue color spectrum hex picker accent",
    snippet: `<PerceptualHueRuler />`,
    render: (k) => <PerceptualHueRuler key={k} />,
  },
  {
    num: "23",
    title: "KELVIN DIAL",
    suite: "COLOR",
    suiteLabel: "COLOR",
    wide: true,
    hint: "Scrub tungsten 2700K to daylight 6500K",
    keywords: "kelvin temperature white balance warm cool",
    snippet: `<KelvinTempDial />`,
    render: (k) => <KelvinTempDial key={k} />,
  },
  {
    num: "24",
    title: "OPTICAL LOUPE",
    suite: "COLOR",
    suiteLabel: "COLOR",
    hint: "Drag magnifying ring over dot matrix",
    keywords: "loupe magnifier dot density optical",
    snippet: `<OpticalLoupeInspector />`,
    render: (k) => <OpticalLoupeInspector key={k} />,
  },
  {
    num: "25",
    title: "EXPOSURE COMP",
    suite: "COLOR",
    suiteLabel: "COLOR",
    wide: true,
    hint: "Drag from center 0.0 EV (-3 to +3)",
    keywords: "ev exposure compensation bipolar",
    snippet: `<BipolarExposureBar />`,
    render: (k) => <BipolarExposureBar key={k} />,
  },
  {
    num: "26",
    title: "DITHER MATRIX",
    suite: "COLOR",
    suiteLabel: "COLOR",
    hint: "Switch 5 algorithmic 7×7 formations",
    keywords: "dither pattern matrix grid spiral",
    snippet: `<PatternDitherSwitcher />`,
    render: (k) => <PatternDitherSwitcher key={k} />,
  },

  // SUITE D: STUDIO (27–32)
  {
    num: "27",
    title: "CAPSULE BAR CHART",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    wide: true,
    hint: "Scrub lollipop needle across bars",
    keywords: "bar chart telemetry data viz",
    snippet: `<TactileBarChart />`,
    render: (k) => <TactileBarChart key={k} />,
  },
  {
    num: "28",
    title: "SPARKLINE LOUPE",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    hint: "Drag node along spline milestones",
    keywords: "sparkline chart curve delta",
    snippet: `<InteractiveSparklineLoupe />`,
    render: (k) => <InteractiveSparklineLoupe key={k} />,
  },
  {
    num: "29",
    title: "PARAMETRIC EQ",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    hint: "Drag any band to pull neighbors",
    keywords: "eq equalizer audio frequency bands",
    snippet: `<CoupledParametricEQ />`,
    render: (k) => <CoupledParametricEQ key={k} />,
  },
  {
    num: "30",
    title: "SCRATCH PLATTER",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    hint: "Grab and flick turntable disc",
    keywords: "turntable platter scratch rpm pitch",
    snippet: `<InertialScratchPlatter />`,
    render: (k) => <InertialScratchPlatter key={k} />,
  },
  {
    num: "31",
    title: "SPRING TUNER",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    hint: "Tune global physics when PATCH is active",
    keywords: "spring physics tuner stiffness damping",
    snippet: `<LiveSpringTuner />`,
    render: (k) => <LiveSpringTuner key={k} />,
  },
  {
    num: "32",
    title: "GAIN & LIMITER",
    suite: "STUDIO",
    suiteLabel: "STUDIO",
    hint: "Drag limiter threshold needle vertically",
    keywords: "gain meter peak limiter audio db",
    snippet: `<PeakHoldGainMeter />`,
    render: (k) => <PeakHoldGainMeter key={k} />,
  },

  // SUITE E: UI (33–38)
  {
    num: "33",
    title: "MAGNETIC OTP",
    suite: "UI",
    suiteLabel: "UI",
    wide: true,
    hint: "Type, paste 6 digits, or tap Autofill",
    keywords: "otp pin code input magnetic",
    snippet: `<MagneticOtpStrip />`,
    render: (k) => <MagneticOtpStrip key={k} />,
  },
  {
    num: "34",
    title: "PULL TO REFRESH",
    suite: "UI",
    suiteLabel: "UI",
    hint: "Pull down past threshold to sync",
    keywords: "pull refresh loader teardrop",
    snippet: `<ElasticPullToRefresh />`,
    render: (k) => <ElasticPullToRefresh key={k} />,
  },
  {
    num: "35",
    title: "RADIAL SPEED DIAL",
    suite: "UI",
    suiteLabel: "UI",
    hint: "Toggle + FAB and hover arc actions",
    keywords: "fab radial menu speed dial",
    snippet: `<RadialSpeedDialFab />`,
    render: (k) => <RadialSpeedDialFab key={k} />,
  },
  {
    num: "36",
    title: "MILESTONE RULER",
    suite: "UI",
    suiteLabel: "UI",
    wide: true,
    hint: "Drag or click steps 01 through 05",
    keywords: "workflow progress steps milestone",
    snippet: `<WorkflowMilestoneRuler />`,
    render: (k) => <WorkflowMilestoneRuler key={k} />,
  },
  {
    num: "37",
    title: "KINETIC TAGS",
    suite: "UI",
    suiteLabel: "UI",
    hint: "Flick carousel strip across center needle",
    keywords: "carousel tags strip kinetic",
    snippet: `<CenterFocusTagCarousel />`,
    render: (k) => <CenterFocusTagCarousel key={k} />,
  },
  {
    num: "38",
    title: "PRECISION RATING",
    suite: "UI",
    suiteLabel: "UI",
    wide: true,
    hint: "Scrub score 0.0–10.0 to morph glyph",
    keywords: "rating score ruler feedback",
    snippet: `<PrecisionRatingRuler />`,
    render: (k) => <PrecisionRatingRuler key={k} />,
  },
];

/* -------------------------------------------------------------------------- */
/* FLOATING STICKY CONTROL BAR                                                */
/* -------------------------------------------------------------------------- */

function StickyControlBar({
  suite,
  onSuiteChange,
  searchQuery,
  onSearchChange,
  visibleCount,
  searchInputRef,
  onOpenPalette,
}: {
  suite: SuiteFilter;
  onSuiteChange: (s: SuiteFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  visibleCount: number;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenPalette: () => void;
}) {
  const layoutId = useId();
  const { mode, toggleTheme } = useThemeTokens();
  const {
    enabled: audioEnabled,
    voice,
    impulseSeq,
    toggle: toggleAudio,
    cycleVoice,
    playClick,
  } = useTactileSound();

  return (
    <div className="sticky top-4 z-40 mx-auto mb-3 flex w-full max-w-[1200px] justify-center px-4 md:px-10">
      <div
        style={{
          backgroundColor: "var(--bg-stage-translucent)",
          boxShadow: "0 0 0 1px var(--hairline), var(--dock-shadow)",
          fontFamily: FONT_STACK,
        }}
        className="theme-transition flex w-full flex-wrap items-center justify-between gap-2.5 rounded-full px-2.5 py-2 backdrop-blur-xl"
      >
        {/* Magnetic Suite Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter component suites"
          className="flex flex-wrap items-center gap-0.5"
        >
          {SUITE_TABS.map((tab) => {
            const isActive = tab.id === suite;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (tab.id !== suite) {
                    playClick(1);
                    onSuiteChange(tab.id);
                  }
                }}
                className={`relative z-10 cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wider ${FOCUS_RING_CLASS}`}
              >
                {isActive && (
                  <motion.div
                    layoutId={`dock-suite-${layoutId}`}
                    transition={DETENT_SPRING}
                    style={{
                      backgroundColor: COLORS.hardwareBg,
                      filter: UNIFIED_SHADOW,
                    }}
                    className="absolute inset-0 -z-10 rounded-full"
                  />
                )}
                <span
                  style={{
                    color: isActive ? COLORS.hardwareInk : COLORS.muted,
                  }}
                  className="transition-colors duration-150"
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Search + Palette + Audio + Voice + Theme */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Compact Search Pill */}
          <div
            style={{
              backgroundColor: COLORS.well,
              boxShadow: COLORS.wellHighlight,
            }}
            className="theme-transition flex h-8 items-center gap-2 rounded-full px-3"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              style={{ color: COLORS.muted }}
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search # or name…"
              aria-label="Filter instruments"
              style={{ color: COLORS.inkPrimary }}
              className="w-24 bg-transparent text-[11px] font-medium placeholder:text-[var(--ink-muted)] focus:outline-none sm:w-32"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange("")}
                style={{ color: COLORS.muted }}
                className="cursor-pointer text-[11px] font-semibold hover:opacity-80"
              >
                ×
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playClick(0.9);
                onOpenPalette();
              }}
              aria-label="Open command palette"
              title="Command palette (/ or ⌘K)"
              className={`cursor-pointer rounded-full px-1.5 py-0.5 text-[9px] font-semibold tracking-wider ${FOCUS_RING_CLASS}`}
              style={{
                backgroundColor: COLORS.stage,
                color: COLORS.muted,
              }}
            >
              /
            </button>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{
                backgroundColor: COLORS.stage,
                color: COLORS.muted,
              }}
            >
              <OdometerValue
                value={String(visibleCount).padStart(2, "0")}
                fontSize={10}
                slotHeight={13}
                charWidth="6.2px"
              />
            </span>
          </div>

          {/* Tactile Audio Toggle Pill */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={PRESS_SPRING}
            onClick={toggleAudio}
            aria-pressed={audioEnabled}
            aria-label="Toggle tactile detent audio"
            style={{
              backgroundColor: audioEnabled ? COLORS.hardwareBg : COLORS.well,
              color: audioEnabled ? COLORS.hardwareInk : COLORS.inkPrimary,
              boxShadow: audioEnabled ? "none" : COLORS.wellHighlight,
              filter: audioEnabled ? UNIFIED_SHADOW : "none",
            }}
            className={`theme-transition relative inline-flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-[10px] font-semibold tracking-wider select-none ${FOCUS_RING_CLASS}`}
          >
            {/* Animated Micro-Waveform Bars + Impulse Ring */}
            <span className="flex h-3 items-center gap-[2px]">
              {[0.55, 1, 0.7].map((amp, i) => (
                <motion.span
                  key={i}
                  animate={
                    audioEnabled
                      ? { scaleY: [amp, 1, 0.45, amp] }
                      : { scaleY: 0.35 }
                  }
                  transition={
                    audioEnabled
                      ? {
                          repeat: Infinity,
                          duration: 0.9,
                          delay: i * 0.14,
                          ease: "easeInOut",
                        }
                      : { duration: 0.2 }
                  }
                  style={{
                    width: 2.5,
                    height: 11,
                    borderRadius: 9999,
                    backgroundColor: "currentColor",
                    transformOrigin: "center center",
                  }}
                />
              ))}
            </span>
            <span>AUDIO:</span>
            <OdometerValue
              value={audioEnabled ? "ON" : "OFF"}
              direction={audioEnabled ? 1 : -1}
              fontSize={10}
              slotHeight={13}
              charWidth="6.5px"
            />
            {impulseSeq > 0 && (
              <motion.span
                key={impulseSeq}
                initial={{ scale: 0.9, opacity: 0.65 }}
                animate={{ scale: 1.28, opacity: 0 }}
                transition={{ duration: 0.32 }}
                style={{ backgroundColor: "currentColor" }}
                className="pointer-events-none absolute inset-0 rounded-full"
              />
            )}
          </motion.button>

          {/* Voice Selector Micro-Pill (visible when audio enabled) */}
          {audioEnabled && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              whileTap={{ scale: 0.96 }}
              transition={PRESS_SPRING}
              onClick={cycleVoice}
              aria-label={`Audio voice: ${voice}. Click to switch`}
              title={`Acoustic profile (${SOUND_VOICES.map((v) => v.toUpperCase()).join(" / ")})`}
              style={{
                backgroundColor: COLORS.well,
                color: COLORS.inkPrimary,
                boxShadow: COLORS.wellHighlight,
              }}
              className={`theme-transition inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[9px] font-semibold tracking-wider select-none ${FOCUS_RING_CLASS}`}
            >
              {voice.toUpperCase()}
            </motion.button>
          )}

          {/* Tactile Theme Switcher Pill */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={PRESS_SPRING}
            onClick={() => {
              playClick(1);
              toggleTheme();
            }}
            aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
            aria-pressed={mode === "dark"}
            style={{
              backgroundColor: COLORS.hardwareBg,
              color: COLORS.hardwareInk,
              filter: UNIFIED_SHADOW,
            }}
            className={`theme-transition inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[10px] font-semibold tracking-wider select-none ${FOCUS_RING_CLASS}`}
          >
            {mode === "dark" ? (
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            ) : (
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <circle cx="12" cy="12" r="4" />
                <line x1="12" y1="2" x2="12" y2="4" />
                <line x1="12" y1="20" x2="12" y2="22" />
                <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
                <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
                <line x1="2" y1="12" x2="4" y2="12" />
                <line x1="20" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="19.07" x2="6.34" y2="17.66" />
                <line x1="17.66" y1="6.34" x2="19.07" y2="4.93" />
              </svg>
            )}
            <OdometerValue
              value={mode === "dark" ? "DARK" : "LIGHT"}
              direction={mode === "dark" ? 1 : -1}
              fontSize={10}
              slotHeight={13}
              charWidth="6.5px"
            />
          </motion.button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* LAB & WORKBENCH CONTROL STRIP                                              */
/* -------------------------------------------------------------------------- */

function LabControlStrip() {
  const {
    patchEnabled,
    setPatchEnabled,
    preset,
    applyPreset,
    curveOverlay,
    setCurveOverlay,
    telemetryEnabled,
    setTelemetryEnabled,
  } = useTactileLab();
  const { playClick } = useTactileSound();
  const [tokensOpen, setTokensOpen] = useState(false);

  const presetKeys: PresetName[] = ["DEFAULT", "TIGHT", "DRIFT", "BOUNCE"];

  return (
    <div className="mx-auto mb-10 flex w-full max-w-[1200px] flex-col items-center px-4 md:px-10">
      <div
        style={{
          backgroundColor: COLORS.stage,
          boxShadow: "0 0 0 1px var(--hairline)",
          fontFamily: FONT_STACK,
        }}
        className="theme-transition flex w-full flex-wrap items-center justify-between gap-2 rounded-full px-3 py-1.5"
      >
        {/* Left: Live Patchbay + Spring Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={patchEnabled}
            onClick={() => {
              playClick(1);
              setPatchEnabled(!patchEnabled);
            }}
            style={{
              backgroundColor: patchEnabled ? COLORS.hardwareBg : COLORS.well,
              color: patchEnabled ? COLORS.hardwareInk : COLORS.muted,
              boxShadow: patchEnabled ? "none" : COLORS.wellHighlight,
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-[9px] font-semibold tracking-[0.14em] transition-colors ${FOCUS_RING_CLASS}`}
            title="Patch #31 Spring Tuner & #22 Spectrum Hue globally across library"
          >
            PATCH: {patchEnabled ? "LINKED" : "LOCAL"}
          </button>

          <span
            className="mx-0.5 text-[9px] font-semibold tracking-wider"
            style={{ color: COLORS.muted }}
          >
            PRESET
          </span>

          <div
            style={{
              backgroundColor: COLORS.well,
              boxShadow: COLORS.wellHighlight,
            }}
            className="flex items-center gap-0.5 rounded-full p-0.5"
          >
            {presetKeys.map((p) => {
              const active = preset === p;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    playClick(0.95);
                    applyPreset(p);
                  }}
                  style={{
                    backgroundColor: active ? COLORS.hardwareBg : "transparent",
                    color: active ? COLORS.hardwareInk : COLORS.muted,
                  }}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[9px] font-semibold tracking-wider transition-colors ${FOCUS_RING_CLASS}`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Gaussian Curve, Telemetry HUD, Token Lab */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={curveOverlay}
            onClick={() => {
              playClick(0.9);
              setCurveOverlay(!curveOverlay);
            }}
            style={{
              backgroundColor: curveOverlay ? COLORS.hardwareBg : COLORS.well,
              color: curveOverlay ? COLORS.hardwareInk : COLORS.muted,
              boxShadow: curveOverlay ? "none" : COLORS.wellHighlight,
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] transition-colors ${FOCUS_RING_CLASS}`}
            title="Show live Gaussian bell-curve equation overlays on rulers"
          >
            CURVE {curveOverlay ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            aria-pressed={telemetryEnabled}
            onClick={() => {
              playClick(0.9);
              setTelemetryEnabled(!telemetryEnabled);
            }}
            style={{
              backgroundColor: telemetryEnabled
                ? COLORS.hardwareBg
                : COLORS.well,
              color: telemetryEnabled ? COLORS.hardwareInk : COLORS.muted,
              boxShadow: telemetryEnabled ? "none" : COLORS.wellHighlight,
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] transition-colors ${FOCUS_RING_CLASS}`}
            title="Show live 120Hz frame pacing & pointer velocity HUD"
          >
            TELEMETRY {telemetryEnabled ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            aria-expanded={tokensOpen}
            onClick={() => {
              playClick(0.95);
              setTokensOpen((v) => !v);
            }}
            style={{
              backgroundColor: tokensOpen ? COLORS.hardwareBg : COLORS.well,
              color: tokensOpen ? COLORS.hardwareInk : COLORS.muted,
              boxShadow: tokensOpen ? "none" : COLORS.wellHighlight,
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-[9px] font-semibold tracking-[0.12em] transition-colors ${FOCUS_RING_CLASS}`}
          >
            TOKENS {tokensOpen ? "−" : "+"}
          </button>
        </div>
      </div>

      <TokenWorkbenchDrawer open={tokensOpen} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* INSTRUMENT PLINTH CARD                                                     */
/* -------------------------------------------------------------------------- */

function InstrumentPlinth({
  item,
  onInspect,
}: {
  item: InstrumentEntry;
  onInspect: (item: InstrumentEntry) => void;
}) {
  const [resetKey, setResetKey] = useState(0);
  const [isInteracting, setIsInteracting] = useState(false);
  const { playClick } = useTactileSound();

  // Bug #12 fix: keep interacting true even if pointer drags outside plinth bounds
  useEffect(() => {
    if (!isInteracting) return;
    const end = () => setIsInteracting(false);
    window.addEventListener("pointerup", end, { passive: true });
    window.addEventListener("pointercancel", end, { passive: true });
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [isInteracting]);

  return (
    <motion.section
      layout
      id={`instrument-${item.num}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2 }}
      style={{
        backgroundColor: COLORS.stage,
        boxShadow: "0 0 0 1px var(--hairline)",
      }}
      className={[
        "theme-transition group relative flex min-h-[320px] flex-col justify-between rounded-[28px] p-6",
        item.wide ? "md:col-span-2" : "",
      ].join(" ")}
    >
      {/* Consistent Card Micro-Header */}
      <header className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-semibold tracking-[0.14em] tabular-nums"
          style={{ color: COLORS.inkPrimary }}
        >
          <span style={{ color: COLORS.muted }}>{item.num} / </span>
          {item.title}
        </span>

        {/* Quiet Hover-Revealed Utility Pills */}
        <div className="flex items-center gap-1.5 opacity-100 transition-opacity duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            aria-label={`Reset ${item.title}`}
            title="Reset state"
            onClick={() => {
              playClick(0.8);
              setResetKey((k) => k + 1);
            }}
            style={{
              backgroundColor: COLORS.well,
              color: COLORS.muted,
              boxShadow: COLORS.wellHighlight,
            }}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:text-[var(--ink-primary)] ${FOCUS_RING_CLASS}`}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <polyline points="3 3 3 8 8 8" />
            </svg>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            aria-label={`Inspect ${item.title}`}
            title="Focus stage"
            onClick={() => {
              playClick(0.9);
              onInspect(item);
            }}
            style={{
              backgroundColor: COLORS.well,
              color: COLORS.muted,
              boxShadow: COLORS.wellHighlight,
            }}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors hover:text-[var(--ink-primary)] ${FOCUS_RING_CLASS}`}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="15 3 21 3 21 9" />
              <polyline points="9 21 3 21 3 15" />
              <line x1="21" y1="3" x2="14" y2="10" />
              <line x1="3" y1="21" x2="10" y2="14" />
            </svg>
          </motion.button>
        </div>
      </header>

      {/* Interactive Stage */}
      <div
        onPointerDown={() => setIsInteracting(true)}
        className="my-4 flex min-h-[200px] w-full items-center justify-center overflow-visible"
      >
        {item.render(resetKey)}
      </div>

      {/* Subtle Interaction Hint */}
      <footer className="flex items-center justify-between">
        <span
          className="text-[11px] font-medium transition-opacity duration-200"
          style={{
            color: COLORS.muted,
            opacity: isInteracting ? 0.2 : 0.85,
          }}
        >
          {item.hint}
        </span>
        <span
          className="text-[10px] font-semibold tracking-[0.14em]"
          style={{
            color: COLORS.muted,
            opacity: isInteracting ? 0.2 : 0.65,
          }}
        >
          {item.suiteLabel}
        </span>
      </footer>
    </motion.section>
  );
}

/* -------------------------------------------------------------------------- */
/* EXHIBITION PAGE                                                            */
/* -------------------------------------------------------------------------- */

function parseInitialHash(): {
  suite: SuiteFilter;
  q: string;
  focusNum: string | null;
} {
  if (typeof window === "undefined") {
    return { suite: "ALL", q: "", focusNum: null };
  }
  try {
    const raw = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(raw);
    const s = params.get("suite")?.toUpperCase() as SuiteFilter | undefined;
    const validSuite = SUITE_TABS.some((t) => t.id === s) ? s! : "ALL";
    const q = params.get("q") ?? "";
    const focusNum = params.get("focus");
    return { suite: validSuite, q, focusNum };
  } catch {
    return { suite: "ALL", q: "", focusNum: null };
  }
}

function ExhibitionApp() {
  const initialHash = useMemo(() => parseInitialHash(), []);
  const [suite, setSuite] = useState<SuiteFilter>(initialHash.suite);
  const [searchQuery, setSearchQuery] = useState(initialHash.q);
  const [focusedItem, setFocusedItem] = useState<FocusInstrument | null>(() => {
    if (!initialHash.focusNum) return null;
    return INSTRUMENTS.find((i) => i.num === initialHash.focusNum) ?? null;
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const { mode, toggleTheme } = useThemeTokens();
  const { toggle: toggleAudio, playClick } = useTactileSound();

  // Sync URL hash state cleanly for shareable deep-links (#suite=&theme=&focus=&q=)
  useEffect(() => {
    const params = new URLSearchParams();
    if (suite !== "ALL") params.set("suite", suite);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (focusedItem) params.set("focus", focusedItem.num);
    if (mode === "dark") params.set("theme", "dark");
    const nextHash = params.toString();
    const target = nextHash ? `#${nextHash}` : window.location.pathname + window.location.search;
    if (
      (nextHash ? `#${nextHash}` : "") !== window.location.hash
    ) {
      window.history.replaceState(null, "", target);
    }
  }, [suite, searchQuery, focusedItem, mode]);

  // Global keyboard shortcuts: / or Cmd/Ctrl+K (palette), D (theme), M (sound)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        if (e.key === "Escape") target.blur();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        playClick(1);
        toggleTheme();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleAudio();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [playClick, toggleAudio, toggleTheme]);

  const visibleInstruments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INSTRUMENTS.filter((item) => {
      if (suite !== "ALL" && item.suite !== suite) return false;
      if (!q) return true;
      return (
        item.num.includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.suiteLabel.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, suite]);

  return (
    <div
      style={{
        backgroundColor: COLORS.canvas,
        color: COLORS.inkPrimary,
        fontFamily: FONT_STACK,
      }}
      className="theme-transition min-h-screen w-full"
    >
      <ScrollProgressRuler />

      {/* Editorial Hero Header */}
      <header className="mx-auto max-w-[1200px] px-6 pt-16 pb-10 md:px-10 md:pt-24">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="flex flex-col gap-3">
            <span
              className="text-[11px] font-semibold tracking-[0.2em] uppercase"
              style={{ color: COLORS.muted }}
            >
              DESIGN SYSTEM // V1.0 — 120FPS SPRING ENGINE
            </span>
            <h1 className="text-[34px] leading-[1.06] font-semibold tracking-[-0.03em] md:text-[48px]">
              Neo-Tactile Instruments
            </h1>
            <p
              className="max-w-[560px] text-[15px] leading-relaxed font-medium"
              style={{ color: COLORS.muted }}
            >
              Precision analog controls, magnetic detents, and GPU-accelerated
              Gaussian proximity fields engineered for Ceramic Studio &amp; Matte
              Obsidian hardware.
            </p>
          </div>

          {/* Live Rolling Count Badge */}
          <div
            style={{
              backgroundColor: COLORS.hardwareBg,
              color: COLORS.hardwareInk,
              filter: UNIFIED_SHADOW,
            }}
            className="theme-transition inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full px-4 text-[11px] font-semibold tracking-[0.14em] md:self-end"
          >
            <OdometerValue
              value={String(visibleInstruments.length).padStart(2, "0")}
              fontSize={13}
              slotHeight={18}
              charWidth="8.2px"
            />
            <span>INSTRUMENTS</span>
          </div>
        </div>

        {/* Signature Interactive Hero Wave Divider */}
        <HeroWaveDivider />
      </header>

      {/* Floating Sticky Control Bar + Lab Strip */}
      <StickyControlBar
        suite={suite}
        onSuiteChange={setSuite}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        visibleCount={visibleInstruments.length}
        searchInputRef={searchInputRef}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <LabControlStrip />

      {/* Architectural Component Gallery Grid */}
      <main className="mx-auto max-w-[1200px] px-6 pb-20 md:px-10">
        {visibleInstruments.length === 0 ? (
          <div
            style={{
              backgroundColor: COLORS.stage,
              boxShadow: "0 0 0 1px var(--hairline)",
            }}
            className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[28px] p-10 text-center"
          >
            <span
              className="text-[13px] font-semibold tracking-wider"
              style={{ color: COLORS.muted }}
            >
              NO INSTRUMENTS MATCH &ldquo;{searchQuery.toUpperCase()}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSuite("ALL");
              }}
              style={{
                backgroundColor: COLORS.hardwareBg,
                color: COLORS.hardwareInk,
                filter: UNIFIED_SHADOW,
              }}
              className="cursor-pointer rounded-full px-4 py-1.5 text-[11px] font-semibold tracking-wider"
            >
              RESET FILTERS
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleInstruments.map((item) => (
              <InstrumentPlinth
                key={item.num}
                item={item}
                onInspect={setFocusedItem}
              />
            ))}
          </div>
        )}
      </main>

      {/* Hardware Spec-Plate Footer */}
      <footer className="mx-auto max-w-[1200px] px-6 pb-16 md:px-10">
        <div className="mb-8 flex w-full items-center justify-between gap-1.5 overflow-hidden">
          {Array.from({ length: 48 }, (_, i) => (
            <div
              key={i}
              style={{
                width: 4.5,
                height: i % 8 === 0 ? 14 : 8,
                borderRadius: 9999,
                backgroundColor: COLORS.tick,
                opacity: 0.65,
              }}
            />
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-col gap-1.5">
            <span
              className="text-[11px] font-semibold tracking-[0.16em]"
              style={{ color: COLORS.inkPrimary }}
            >
              NEO-TACTILE SYSTEM // 38 INSTRUMENTS · 6 SUITES
            </span>
            <div
              className="flex flex-wrap items-center gap-3 text-[11px] font-medium"
              style={{ color: COLORS.muted }}
            >
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>← / →</strong> Step
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>DRAG</strong> Scrub
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>D</strong> Dark Mode
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>M</strong> Audio
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>/</strong> Palette
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: COLORS.inkPrimary }}>ESC</strong> Close
              </span>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={PRESS_SPRING}
            onClick={() => {
              playClick(0.9);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            style={{
              backgroundColor: COLORS.hardwareBg,
              color: COLORS.hardwareInk,
              filter: UNIFIED_SHADOW,
            }}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-5 text-[11px] font-semibold tracking-wider select-none"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="5 12 12 5 19 12" />
            </svg>
            <span>BACK TO TOP</span>
          </motion.button>
        </div>
      </footer>

      {/* Distraction-Free Focus Stage Modal */}
      <FocusStageModal
        instrument={focusedItem}
        onClose={() => setFocusedItem(null)}
      />

      {/* Quick-Jump Command Palette */}
      <CommandPaletteModal
        open={paletteOpen}
        instruments={INSTRUMENTS}
        onSelect={(inst) => setFocusedItem(inst)}
        onClose={() => setPaletteOpen(false)}
      />

      {/* 120Hz Telemetry HUD Pill */}
      <TelemetryHudPill />
    </div>
  );
}

export default function App() {
  return (
    <TactileThemeProvider>
      <TactileSoundProvider defaultEnabled={false}>
        <TactileLabProvider>
          <ExhibitionApp />
        </TactileLabProvider>
      </TactileSoundProvider>
    </TactileThemeProvider>
  );
}
