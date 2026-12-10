import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Keyboard,
  Maximize2,
  Pause,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getLocoById } from '../data/rollingStock';
import { WeatherMode } from '../sim/physics';
import { CameraViewMode, notifySimListeners, simBus } from '../sim/store';
import { soundEngine } from '../audio/soundEngine';

interface LocoPilotHUDProps {
  onPause: () => void;
  onOpenHelp: () => void;
  onToggleFullscreen: () => void;
}

const CAMERA_LABELS: Array<{ id: CameraViewMode; short: string }> = [
  { id: 1, short: '1 Cab' },
  { id: 2, short: '2 Chase' },
  { id: 3, short: '3 Roof' },
  { id: 4, short: '4 Coach' },
  { id: 5, short: '5 Drone' },
];

export const LocoPilotHUD: React.FC<LocoPilotHUDProps> = ({
  onPause,
  onOpenHelp,
  onToggleFullscreen,
}) => {
  const [dockExpanded, setDockExpanded] = useState(true);
  const { physics, corridor, rakeConfig, environment, cameraMode } = simBus;
  const loco = getLocoById(rakeConfig.locoId);
  const isElectric = loco.propulsion === 'electric' || loco.propulsion === 'emu';

  if (!environment.hudVisible) {
    return (
      <div className="fixed top-4 right-4 z-20 pointer-events-auto">
        <button
          type="button"
          onClick={() => {
            simBus.environment.hudVisible = true;
            notifySimListeners();
          }}
          className="rounded border border-[#2D3848] bg-[#0B0E12]/85 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          Show HUD (F1)
        </button>
      </div>
    );
  }

  const formatDist = (m: number) =>
    m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;

  const formatEta = (sec: number) => {
    if (sec <= 0) return '--:--';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  };

  const kavachColor =
    physics.kavachState === 'SPAD_TRIP' || physics.kavachState === 'BRAKE_INTERVENTION'
      ? 'text-red-400 border-red-500/60 bg-[#260D10]/92'
      : physics.kavachState === 'OVERSPEED' || physics.kavachState === 'APPROACH_WARN'
        ? 'text-amber-300 border-amber-500/60 bg-[#23190B]/92'
        : 'text-emerald-400 border-emerald-500/40 bg-[#0D1A16]/90';

  const setCamera = (mode: CameraViewMode) => {
    simBus.cameraMode = mode;
    notifySimListeners();
  };

  const setWeather = (w: WeatherMode) => {
    simBus.environment.weather = w;
    if (w === 'monsoon') simBus.physics.wipersOn = true;
    notifySimListeners();
  };

  const setTimeHours = (h: number) => {
    simBus.environment.timeOfDayHours = h;
    notifySimListeners();
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* TOP-LEFT COMPACT TELEMETRY CLUSTER (Route, Next Station, ETA, Gradient) */}
      <div className="fixed top-4 left-4 max-w-md rounded-md border border-[#293342] bg-[#0B0E12]/88 px-4 py-2.5 shadow-lg pointer-events-auto">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-400 tracking-wide">
              NEXT STATION · {physics.nextStationCode}
            </div>
            <div className="font-display text-xl font-bold text-white leading-tight truncate">
              {physics.nextStationName}
            </div>
          </div>
          <div className="text-right shrink-0 font-mono-num">
            <div className="text-base font-bold text-amber-400">{formatDist(physics.nextStationDistM)}</div>
            <div className="text-[11px] text-slate-400">ETA {formatEta(physics.etaSeconds)}</div>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-[#1E2734] pt-1.5 text-[11px] text-slate-300 font-mono-num">
          <span>{loco.classCode}</span>
          <span aria-hidden="true">·</span>
          <span>GRADE {physics.gradientLabel}</span>
          <span aria-hidden="true">·</span>
          <span>LIMIT {physics.lineSpeedLimitKmh} km/h</span>
          <span aria-hidden="true">·</span>
          <span>{corridor.origin.code}→{corridor.destination.code}</span>
        </div>
      </div>

      {/* TOP-RIGHT COMPACT 4-ASPECT SIGNAL, KAVACH & UTILITY CLUSTER */}
      <div className="fixed top-4 right-4 flex items-start gap-2.5 pointer-events-auto">
        {/* 4-Aspect Signal Preview + Kavach DMI */}
        <div className="flex items-center gap-3 rounded-md border border-[#293342] bg-[#0B0E12]/88 px-3.5 py-2 shadow-lg">
          {/* Code-authored Indian Railways 4-Aspect Signal Mast Icon */}
          <div
            aria-label={`Next Signal ${physics.nextSignalAspect}`}
            className="flex flex-col items-center gap-1 rounded bg-[#07090C] px-1.5 py-1.5 border border-[#2B3544]"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: physics.nextSignalAspect === 'GREEN' ? '#22C55E' : '#1E293B',
                boxShadow: physics.nextSignalAspect === 'GREEN' ? '0 0 8px #22C55E' : 'none',
              }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: physics.nextSignalAspect === 'DOUBLE_YELLOW' ? '#FACC15' : '#1E293B',
                boxShadow: physics.nextSignalAspect === 'DOUBLE_YELLOW' ? '0 0 8px #FACC15' : 'none',
              }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: physics.nextSignalAspect === 'RED' ? '#EF4444' : '#1E293B',
                boxShadow: physics.nextSignalAspect === 'RED' ? '0 0 8px #EF4444' : 'none',
              }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor:
                  physics.nextSignalAspect === 'YELLOW' || physics.nextSignalAspect === 'DOUBLE_YELLOW'
                    ? '#FACC15'
                    : '#1E293B',
                boxShadow:
                  physics.nextSignalAspect === 'YELLOW' || physics.nextSignalAspect === 'DOUBLE_YELLOW'
                    ? '0 0 8px #FACC15'
                    : 'none',
              }}
            />
          </div>
          <div className="font-mono-num">
            <div className="text-[10px] font-semibold text-slate-400">
              {physics.nextSignalLabel} · {formatDist(physics.nextSignalDistM)}
            </div>
            <div className="text-xs font-bold text-white">
              {physics.nextSignalAspect.replace('_', ' ')} ({physics.kavachTargetSpeedKmh} km/h)
            </div>
            <div className={`mt-1 rounded border px-2 py-0.5 text-[10px] font-bold ${kavachColor}`}>
              {physics.kavachMessage}
            </div>
          </div>
        </div>

        {/* Utility Icon Buttons */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={environment.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
              title="Toggle Sound"
              onClick={(e) => {
                e.currentTarget.blur();
                soundEngine.unlock();
                simBus.environment.audioMuted = !simBus.environment.audioMuted;
                notifySimListeners();
              }}
              className="flex h-8 w-8 items-center justify-center rounded border border-[#293342] bg-[#0B0E12]/90 text-slate-200 hover:border-amber-400/70 hover:text-white"
            >
              {environment.audioMuted ? <VolumeX className="h-4 w-4 text-red-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Toggle Fullscreen"
              title="Fullscreen"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              className="flex h-8 w-8 items-center justify-center rounded border border-[#293342] bg-[#0B0E12]/90 text-slate-200 hover:border-amber-400/70 hover:text-white"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Keyboard Controls Help"
              title="Controls (H)"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenHelp();
              }}
              className="flex h-8 w-8 items-center justify-center rounded border border-[#293342] bg-[#0B0E12]/90 text-slate-200 hover:border-amber-400/70 hover:text-white"
            >
              <Keyboard className="h-4 w-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Simulation"
              title="Pause / Route Menu (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="flex h-8 w-8 items-center justify-center rounded border border-[#293342] bg-[#0B0E12]/90 text-slate-200 hover:border-amber-400/70 hover:text-white"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* LIVE CONTEXTUAL SAFETY ALERTS (Neutral Section / Wheel Slip / Whistle Board / VCB Tripped) */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
        {physics.vcbTrippedWarning && (
          <div className="rounded border border-red-500 bg-[#2A0E12]/95 px-4 py-1.5 text-xs font-bold text-red-200 font-mono-num">
            VCB TRIPPED IN NEUTRAL SECTION · PRESS [V] AFTER CLEARING TO RE-CLOSE
          </div>
        )}
        {physics.neutralSectionWarning && !physics.vcbTrippedWarning && (
          <div className="rounded border border-amber-500 bg-[#251A09]/95 px-4 py-1.5 text-xs font-bold text-amber-200 font-mono-num">
            {physics.inNeutralSection
              ? 'IN 25kV OHE NEUTRAL SECTION · COASTING'
              : `NEUTRAL SECTION IN ${Math.round(physics.neutralSectionDistM)}m · OPEN VCB [V] & COAST`}
          </div>
        )}
        {physics.wheelSlip && (
          <div className="rounded border border-amber-400 bg-[#241608]/95 px-4 py-1 text-xs font-bold text-amber-300 font-mono-num">
            WHEEL SLIP DETECTED · PRESS [X] SANDER OR REDUCE THROTTLE
          </div>
        )}
        {physics.approachingWhistleBoard && (
          <div className="rounded border border-yellow-400/80 bg-[#1F1C08]/92 px-3.5 py-1 text-xs font-bold text-yellow-300 font-mono-num">
            W/L WHISTLE BOARD AHEAD · SOUND HORN [SPACE]
          </div>
        )}
      </div>

      {/* UNIFIED COLLAPSIBLE BOTTOM LOCO PILOT CONTROL DOCK (Zero side-panel clutter) */}
      <div className="fixed bottom-3 left-0 right-0 flex justify-center px-3 pointer-events-none">
        <div
          className="flex flex-col items-center pointer-events-auto transition-transform duration-200"
          style={{
            width: 'min(1080px, 96vw)',
            transform: dockExpanded ? 'translateY(0)' : 'translateY(calc(100% - 26px))',
          }}
        >
          {/* Collapse / Expand Handle */}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setDockExpanded((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-t border border-b-0 border-[#2B3544] bg-[#0B0E12]/92 px-4 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
          >
            {dockExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            {dockExpanded ? 'Hide Controls' : 'Show Loco Desk'}
          </button>

          {/* Main Horizontal Desk Instrument Strip */}
          <div className="w-full rounded-md border border-[#2B3544] bg-[#0B0E12]/92 px-4 py-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Hero Speedometer + Tractive Effort */}
            <div className="flex items-center gap-4 border-r border-[#1F2937] pr-4">
              <div>
                <div className="text-[10px] font-semibold text-slate-400 tracking-wider">SPEED</div>
                <div className="flex items-baseline gap-1">
                  <span
                    data-testid="hud-speed"
                    className="font-mono-num text-4xl font-bold leading-none text-white"
                  >
                    {Math.round(physics.speedKmh)}
                  </span>
                  <span className="text-xs font-semibold text-slate-400">km/h</span>
                </div>
              </div>
              <div className="space-y-1 text-[11px] font-mono-num">
                <div className="text-emerald-400">
                  TE {Math.round(physics.tractiveEffortKn)} kN
                </div>
                <div className="text-amber-400">
                  {loco.propulsion === 'diesel'
                    ? `RPM ${Math.round(physics.dieselRpm)}`
                    : `OHE ${physics.pantographHeight > 0.85 && physics.vcbClosed && !physics.inNeutralSection ? '25.0 kV' : '0.0 kV'}`}
                </div>
              </div>
            </div>

            {/* Twin-Pipe Air Brake Gauges (BP Front/Rear + FP) */}
            <div className="flex items-center gap-3 border-r border-[#1F2937] pr-4 font-mono-num text-[11px]">
              <div>
                <div className="text-[10px] text-slate-400">BP (F / R)</div>
                <div className="font-bold text-sky-400">
                  {physics.brakePipeFrontKgCm2.toFixed(2)} / {physics.brakePipeRearKgCm2.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">FP / BC</div>
                <div className="font-bold text-slate-200">
                  {physics.feedPipeKgCm2.toFixed(1)} / {physics.brakeCylinderKgCm2.toFixed(1)}
                </div>
              </div>
            </div>

            {/* Interactive Master Controller Controls (Throttle, Brake, Reverser, Panto, VCB, Horn, Sander) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Reverser Toggle */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  const next = physics.reverser === 1 ? 0 : physics.reverser === 0 ? -1 : 1;
                  simBus.physics.reverser = next;
                  soundEngine.playClickTone(440, 0.05);
                  notifySimListeners();
                }}
                className="rounded border border-[#344154] bg-[#141B26] px-2.5 py-1.5 text-xs font-mono-num font-bold text-amber-300 hover:border-amber-400"
                title="Reverser (R/F)"
              >
                REV: {physics.reverser === 1 ? 'FWD' : physics.reverser === -1 ? 'REV' : 'NEU'}
              </button>

              {/* Throttle Notch - / + */}
              <div className="flex items-center rounded border border-[#344154] bg-[#141B26]">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Decrease Throttle"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    simBus.physics.throttleNotch = Math.max(0, simBus.physics.throttleNotch - 1);
                    soundEngine.playClickTone(380, 0.04);
                    notifySimListeners();
                  }}
                  className="px-2 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                >
                  −
                </button>
                <span data-testid="hud-notch" className="px-1.5 text-xs font-mono-num font-bold text-emerald-400">
                  N{physics.throttleNotch}
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Increase Throttle"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    soundEngine.unlock();
                    simBus.physics.throttleNotch = Math.min(8, simBus.physics.throttleNotch + 1);
                    soundEngine.playClickTone(520, 0.04);
                    notifySimListeners();
                  }}
                  className="px-2 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                >
                  +
                </button>
              </div>

              {/* A9 Train Brake Release / Apply */}
              <div className="flex items-center rounded border border-[#344154] bg-[#141B26]">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Release Train Brake"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    simBus.physics.trainBrakeA9 = Math.max(0, Number((simBus.physics.trainBrakeA9 - 0.2).toFixed(2)));
                    notifySimListeners();
                  }}
                  className="px-2 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                >
                  REL
                </button>
                <span className="px-1 text-xs font-mono-num font-bold text-red-400">
                  A9 {Math.round(Math.min(1, physics.trainBrakeA9) * 100)}%
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Apply Train Brake"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    simBus.physics.trainBrakeA9 = Math.min(1, Number((simBus.physics.trainBrakeA9 + 0.2).toFixed(2)));
                    soundEngine.playAirBrakeHiss(0.45);
                    notifySimListeners();
                  }}
                  className="px-2 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                >
                  BRK
                </button>
              </div>

              {isElectric && (
                <>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      simBus.physics.pantographRaised = !simBus.physics.pantographRaised;
                      if (!simBus.physics.pantographRaised) simBus.physics.vcbClosed = false;
                      soundEngine.playClickTone(600, 0.07);
                      notifySimListeners();
                    }}
                    className={`rounded border px-2.5 py-1.5 text-xs font-semibold ${
                      physics.pantographRaised
                        ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                        : 'border-[#344154] bg-[#141B26] text-slate-400'
                    }`}
                  >
                    Panto
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (simBus.physics.pantographRaised) {
                        simBus.physics.vcbClosed = !simBus.physics.vcbClosed;
                        soundEngine.playClickTone(320, 0.08);
                        notifySimListeners();
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-xs font-semibold ${
                      physics.vcbClosed
                        ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                        : 'border-red-500/60 bg-red-950/50 text-red-300'
                    }`}
                  >
                    <Zap className="h-3 w-3" />
                    VCB
                  </button>
                </>
              )}

              <button
                type="button"
                tabIndex={-1}
                onMouseDown={() => {
                  soundEngine.unlock();
                  simBus.physics.hornActive = true;
                  notifySimListeners();
                }}
                onMouseUp={() => {
                  simBus.physics.hornActive = false;
                  notifySimListeners();
                }}
                onMouseLeave={() => {
                  simBus.physics.hornActive = false;
                }}
                className={`rounded border px-2.5 py-1.5 text-xs font-bold ${
                  physics.hornActive
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-[#344154] bg-[#141B26] text-amber-300 hover:border-amber-400'
                }`}
              >
                Horn
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  simBus.physics.sanderActive = !simBus.physics.sanderActive;
                  notifySimListeners();
                }}
                className={`rounded border px-2 py-1.5 text-xs font-semibold ${
                  physics.sanderActive
                    ? 'border-amber-400 bg-amber-950/70 text-amber-300'
                    : 'border-[#344154] bg-[#141B26] text-slate-400'
                }`}
                title="Track Sander (X)"
              >
                Sand
              </button>
            </div>
          </div>

          {/* Second Compact Row: 5 Camera Presets + Time of Day Slider + Weather Controls */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#1D2634] pt-2.5">
            {/* 5 Camera Views */}
            <div className="flex items-center gap-1">
              <Camera className="h-3.5 w-3.5 text-slate-400 mr-1" />
              {CAMERA_LABELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCamera(c.id);
                  }}
                  className={`rounded px-2.5 py-1 text-[11px] font-semibold transition whitespace-nowrap shrink-0 ${
                    cameraMode === c.id
                      ? 'bg-[#C81E1E] text-white'
                      : 'bg-[#151D29] text-slate-300 hover:bg-[#1E293B]'
                  }`}
                >
                  {c.short}
                </button>
              ))}
            </div>

            {/* Real-time Time of Day Slider + Quick Presets + Weather Switcher */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <div className="flex items-center gap-1">
                  {[
                    { label: 'Dawn', h: 6.0 },
                    { label: 'Noon', h: 12.5 },
                    { label: 'Dusk', h: 18.0 },
                    { label: 'Night', h: 22.0 },
                  ].map((p) => {
                    const active = Math.abs(environment.timeOfDayHours - p.h) <= 1.2;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setTimeHours(p.h);
                        }}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-[#151D29] text-slate-300 hover:text-white'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="range"
                  aria-label="Time of Day"
                  min={0}
                  max={23.5}
                  step={0.5}
                  value={environment.timeOfDayHours}
                  onChange={(e) => setTimeHours(Number(e.target.value))}
                  className="w-20 accent-amber-400"
                />
                <span className="font-mono-num text-[11px] text-slate-300 w-10">
                  {Math.floor(environment.timeOfDayHours).toString().padStart(2, '0')}:
                  {environment.timeOfDayHours % 1 >= 0.5 ? '30' : '00'}
                </span>
              </div>

              <div className="flex items-center gap-1 border-l border-[#1F2937] pl-2.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setWeather('clear');
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                    environment.weather === 'clear'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#151D29] text-slate-300 hover:text-white'
                  }`}
                >
                  <Sun className="h-3 w-3" />
                  Clear
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setWeather('monsoon');
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                    environment.weather === 'monsoon'
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#151D29] text-slate-300 hover:text-white'
                  }`}
                >
                  <CloudRain className="h-3 w-3" />
                  Monsoon
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setWeather('fog');
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                    environment.weather === 'fog'
                      ? 'bg-slate-400 text-slate-950'
                      : 'bg-[#151D29] text-slate-300 hover:text-white'
                  }`}
                >
                  <CloudFog className="h-3 w-3" />
                  Fog
                </button>
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
