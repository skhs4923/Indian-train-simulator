import React, { useMemo, useState } from 'react';
import {
  Clock,
  CloudFog,
  CloudRain,
  DoorOpen,
  Keyboard,
  MapPin,
  Maximize2,
  Pause,
  Signal,
  SlidersHorizontal,
  Sun,
  TrainFront,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCoachById, getLocoById } from '../data/rollingStock';
import { sampleTrack } from '../sim/routeEngine';
import {
  WeatherMode,
  hasElectricTractionPower,
  toggleDoorsAtStation,
} from '../sim/physics';
import {
  CameraViewMode,
  getTrainServiceIdentity,
  notifySimListeners,
  simBus,
} from '../sim/store';
import { soundEngine } from '../audio/soundEngine';

interface LocoPilotHUDProps {
  onPause: () => void;
  onOpenHelp: () => void;
  onToggleFullscreen: () => void;
}

const CAMERA_TITLES: Record<CameraViewMode, string> = {
  1: 'LOCO PILOT CAB [CAM 1]',
  2: 'CHASE (EXTERIOR) [CAM 2]',
  3: 'ROOF / OHE VIEW [CAM 3]',
  4: 'STATION / PLATFORM VIEW [CAM 4]',
  5: 'PASSENGER COACH [CAM 5]',
};

const WEATHER_LABELS: Record<WeatherMode, string> = {
  clear: 'SUNNY',
  monsoon: 'MONSOON RAIN',
  fog: 'DENSE FOG',
};

function formatClock(hoursFloat: number, elapsedSec: number): string {
  const totalMin = Math.floor(hoursFloat * 60 + elapsedSec / 60) % (24 * 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function formatDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

export const LocoPilotHUD: React.FC<LocoPilotHUDProps> = ({
  onPause,
  onOpenHelp,
  onToggleFullscreen,
}) => {
  const [quickTrayOpen, setQuickTrayOpen] = useState(false);
  const { physics, corridor, rakeConfig, environment, cameraMode, fps } = simBus;
  const loco = getLocoById(rakeConfig.locoId);
  const coach = getCoachById(rakeConfig.coachId);
  const identity = getTrainServiceIdentity(rakeConfig, corridor);
  const isElectric = loco.propulsion === 'electric' || loco.propulsion === 'emu';

  // Live SVG Elevation Gradient Profile points ahead of the train (Reference Image 2 Bottom-Right!)
  const elevationGraph = useMemo(() => {
    const sampleCount = 14;
    const pts: Array<{ d: number; y: number }> = [];
    for (let i = 0; i < sampleCount; i++) {
      const d = -200 + i * 200;
      const s = sampleTrack(corridor, Math.max(0, physics.distanceM + d));
      pts.push({ d, y: s.y });
    }
    let minY = pts[0].y;
    let maxY = pts[0].y;
    for (const p of pts) {
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const span = Math.max(4, maxY - minY);
    const w = 168;
    const h = 44;
    const coords = pts.map((p, idx) => {
      const x = (idx / (sampleCount - 1)) * w;
      const y = h - 5 - ((p.y - minY) / span) * (h - 12);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const polyline = coords.join(' ');
    const polygon = `0,${h} ${polyline} ${w},${h}`;
    return { polyline, polygon, w, h };
  }, [corridor, Math.floor(physics.distanceM / 40)]);

  if (!environment.hudVisible) {
    return (
      <div className="fixed top-4 right-4 z-20 pointer-events-auto">
        <button
          type="button"
          onClick={() => {
            simBus.environment.hudVisible = true;
            notifySimListeners();
          }}
          className="rounded border border-slate-600/60 bg-[#0E131B]/85 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:text-white"
        >
          Show HUD (F1)
        </button>
      </div>
    );
  }

  const currentClock = formatClock(environment.timeOfDayHours, physics.elapsedSec);
  const etaClock =
    physics.etaSeconds > 0
      ? formatClock(environment.timeOfDayHours, physics.elapsedSec + physics.etaSeconds)
      : '--:--';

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

  const toggleDoors = () => {
    if (physics.speedKmh < 5) {
      simBus.physics = toggleDoorsAtStation(simBus.physics, simBus.corridor);
      soundEngine.playClickTone(simBus.physics.doorsOpen ? 560 : 390, 0.08);
      notifySimListeners();
    }
  };

  const electricTractionReady = hasElectricTractionPower(physics, loco);

  // Shared compact translucent dark-slate card styling matching all 3 reference screenshots (zero backdrop-filter!)
  const slatePanelClass =
    'rounded-md border border-[#64748B]/45 bg-[#121821]/84 shadow-xl pointer-events-auto';

  // Compact utility action buttons (Audio, Fullscreen, Quick Controls, Help, Pause)
  const UtilityButtons = (
    <div className="flex items-center justify-end gap-1.5 pointer-events-auto">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Toggle Quick Desk & Environment Controls"
        title="Desk, Time & Weather Controls"
        onClick={(e) => {
          e.currentTarget.blur();
          setQuickTrayOpen((prev) => !prev);
        }}
        className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition ${
          quickTrayOpen
            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
            : 'border-[#475569]/60 bg-[#111720]/88 text-slate-200 hover:border-slate-400 hover:text-white'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Controls
      </button>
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
        className="flex h-7 w-7 items-center justify-center rounded border border-[#475569]/60 bg-[#111720]/88 text-slate-200 hover:border-slate-400 hover:text-white"
      >
        {environment.audioMuted ? <VolumeX className="h-3.5 w-3.5 text-red-400" /> : <Volume2 className="h-3.5 w-3.5" />}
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
        className="flex h-7 w-7 items-center justify-center rounded border border-[#475569]/60 bg-[#111720]/88 text-slate-200 hover:border-slate-400 hover:text-white"
      >
        <Maximize2 className="h-3.5 w-3.5" />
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
        className="flex h-7 w-7 items-center justify-center rounded border border-[#475569]/60 bg-[#111720]/88 text-slate-200 hover:border-slate-400 hover:text-white"
      >
        <Keyboard className="h-3.5 w-3.5" />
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
        className="flex h-7 w-7 items-center justify-center rounded border border-[#475569]/60 bg-[#111720]/88 text-slate-200 hover:border-slate-400 hover:text-white"
      >
        <Pause className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  // Collapsible Mouse Controls Popover (Cameras 1-5, Throttle/Brake/Panto/VCB/Horn/Doors, Time & Weather)
  const QuickControlsPopover = quickTrayOpen ? (
    <div className="mt-2 w-[312px] rounded-md border border-[#64748B]/55 bg-[#0E141D]/94 p-3 text-xs text-slate-200 shadow-2xl pointer-events-auto">
      <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5 mb-2">
        <span className="font-bold text-amber-300 tracking-wide">CAMERA &amp; DESK CONTROLS</span>
        <span className="font-mono-num text-[10px] text-slate-400">{loco.classCode}</span>
      </div>

      {/* 5 Camera Presets */}
      <div className="grid grid-cols-5 gap-1 mb-2.5">
        {([1, 2, 3, 4, 5] as CameraViewMode[]).map((id) => (
          <button
            key={id}
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setCamera(id);
            }}
            className={`rounded py-1 text-[11px] font-bold transition ${
              cameraMode === id
                ? 'bg-[#C81E1E] text-white'
                : 'bg-[#192331] text-slate-300 hover:bg-[#243246]'
            }`}
          >
            {id === 1 ? '1 Cab' : id === 2 ? '2 Ext' : id === 3 ? '3 Roof' : id === 4 ? '4 Plat' : '5 Pax'}
          </button>
        ))}
      </div>

      {/* Quick Traction, Brake & Loco Toggles */}
      <div className="grid grid-cols-2 gap-1.5 mb-2.5">
        <div className="flex items-center justify-between rounded border border-slate-700 bg-[#141D2A] px-2 py-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Decrease Throttle"
            onClick={(e) => {
              e.currentTarget.blur();
              simBus.physics.throttleNotch = Math.max(0, simBus.physics.throttleNotch - 1);
              notifySimListeners();
            }}
            className="px-1.5 font-bold text-slate-300 hover:text-white"
          >
            −
          </button>
          <span className={`font-mono-num font-bold ${electricTractionReady ? 'text-emerald-400' : 'text-red-400'}`}>
            THROT N{physics.throttleNotch}
          </span>
          <button
            type="button"
            tabIndex={-1}
            disabled={!electricTractionReady}
            aria-label="Increase Throttle"
            title={electricTractionReady ? 'Increase Throttle' : 'Raise Pantograph & Close VCB to apply throttle'}
            onClick={(e) => {
              e.currentTarget.blur();
              soundEngine.unlock();
              if (!hasElectricTractionPower(simBus.physics, loco)) return;
              simBus.physics.throttleNotch = Math.min(8, simBus.physics.throttleNotch + 1);
              notifySimListeners();
            }}
            className={`px-1.5 font-bold ${
              electricTractionReady ? 'text-slate-300 hover:text-white' : 'cursor-not-allowed text-slate-600'
            }`}
          >
            +
          </button>
        </div>

        <div className="flex items-center justify-between rounded border border-slate-700 bg-[#141D2A] px-2 py-1">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Release Train Brake"
            onClick={(e) => {
              e.currentTarget.blur();
              simBus.physics.trainBrakeA9 = Math.max(0, Number((simBus.physics.trainBrakeA9 - 0.25).toFixed(2)));
              notifySimListeners();
            }}
            className="px-1 text-[10px] font-bold text-sky-300 hover:text-white"
          >
            REL
          </button>
          <span className="font-mono-num font-bold text-red-400">A9 {Math.round(physics.trainBrakeA9 * 100)}%</span>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Apply Train Brake"
            onClick={(e) => {
              e.currentTarget.blur();
              simBus.physics.trainBrakeA9 = Math.min(1, Number((simBus.physics.trainBrakeA9 + 0.25).toFixed(2)));
              soundEngine.playAirBrakeHiss(0.45);
              notifySimListeners();
            }}
            className="px-1 text-[10px] font-bold text-red-300 hover:text-white"
          >
            BRK
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-2.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            simBus.physics.reverser = physics.reverser === 1 ? 0 : physics.reverser === 0 ? -1 : 1;
            notifySimListeners();
          }}
          className="rounded border border-slate-600 bg-[#17202E] px-2 py-1 text-[11px] font-bold text-amber-300"
        >
          REV: {physics.reverser === 1 ? 'FWD' : physics.reverser === -1 ? 'REV' : 'NEU'}
        </button>
        {isElectric && (
          <>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                simBus.physics.pantographRaised = !simBus.physics.pantographRaised;
                if (!simBus.physics.pantographRaised) {
                  simBus.physics.vcbClosed = false;
                  simBus.physics.tractiveEffortKn = 0;
                  simBus.physics.throttleFraction = 0;
                  simBus.physics.electricPowerCut = true;
                }
                notifySimListeners();
              }}
              className={`rounded border px-2 py-1 text-[11px] font-bold ${
                physics.pantographRaised
                  ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                  : 'border-slate-600 bg-[#17202E] text-slate-400'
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
                  if (!simBus.physics.vcbClosed) {
                    simBus.physics.tractiveEffortKn = 0;
                    simBus.physics.throttleFraction = 0;
                    simBus.physics.electricPowerCut = true;
                  }
                  notifySimListeners();
                }
              }}
              className={`rounded border px-2 py-1 text-[11px] font-bold ${
                physics.vcbClosed
                  ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                  : 'border-red-500/60 bg-red-950/60 text-red-300'
              }`}
            >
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
          className="rounded border border-amber-500/70 bg-amber-950/40 px-2 py-1 text-[11px] font-bold text-amber-300"
        >
          Horn
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            toggleDoors();
          }}
          className={`rounded border px-2 py-1 text-[11px] font-bold ${
            physics.doorsOpen
              ? 'border-amber-400 bg-amber-950/60 text-amber-200'
              : 'border-slate-600 bg-[#17202E] text-slate-300'
          }`}
        >
          Doors
        </button>
      </div>

      {/* Time of Day & Weather */}
      <div className="border-t border-slate-700/70 pt-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-bold text-slate-400">TIME</span>
          <div className="flex items-center gap-1">
            {[
              { label: 'Dawn', h: 6.2 },
              { label: 'Day', h: 14.4 },
              { label: 'Dusk', h: 18.0 },
              { label: 'Night', h: 22.0 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTimeHours(p.h);
                }}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                  Math.abs(environment.timeOfDayHours - p.h) <= 1.2
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#192331] text-slate-300 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-bold text-slate-400">WEATHER</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setWeather('clear');
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                environment.weather === 'clear' ? 'bg-amber-500 text-slate-950' : 'bg-[#192331] text-slate-300'
              }`}
            >
              <Sun className="h-3 w-3" /> Sunny
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setWeather('monsoon');
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                environment.weather === 'monsoon' ? 'bg-sky-600 text-white' : 'bg-[#192331] text-slate-300'
              }`}
            >
              <CloudRain className="h-3 w-3" /> Monsoon
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setWeather('fog');
              }}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                environment.weather === 'fog' ? 'bg-slate-400 text-slate-950' : 'bg-[#192331] text-slate-300'
              }`}
            >
              <CloudFog className="h-3 w-3" /> Fog
            </button>
          </div>
        </div>
        {/* Master Volume Slider (0.25 default prevents horn/engine clipping) */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-700/50">
          <label htmlFor="hud-volume-slider" className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
            {environment.audioMuted || environment.masterVolume <= 0.01 ? (
              <VolumeX className="h-3 w-3 text-red-400" />
            ) : (
              <Volume2 className="h-3 w-3 text-emerald-400" />
            )}
            VOLUME
          </label>
          <div className="flex items-center gap-2 flex-1 justify-end">
            <input
              id="hud-volume-slider"
              data-testid="master-volume-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={environment.audioMuted ? 0 : Math.round(environment.masterVolume * 100)}
              onChange={(e) => {
                soundEngine.unlock();
                const pct = Number(e.target.value);
                simBus.environment.masterVolume = pct / 100;
                simBus.environment.audioMuted = pct === 0;
                soundEngine.setMuted(pct === 0);
                soundEngine.setVolume(pct / 100);
                notifySimListeners();
              }}
              className="h-1.5 w-32 cursor-pointer accent-amber-400"
            />
            <span className="font-mono-num text-[10px] font-bold text-slate-200 w-8 text-right">
              {environment.audioMuted ? '0%' : `${Math.round(environment.masterVolume * 100)}%`}
            </span>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  // Contextual Safety & Station Arrival Banners (top-center)
  const SafetyAlertBanner = (
    <div className="fixed top-20 left-0 right-0 flex flex-col items-center gap-1.5 pointer-events-none">
      {physics.stationArrived && (
        <div
          data-testid="station-arrived-banner"
          className="flex items-center gap-2.5 rounded-md border border-emerald-400/80 bg-[#0B2318]/94 px-4 py-1.5 text-xs font-bold text-emerald-100 shadow-lg pointer-events-auto"
        >
          <DoorOpen className="h-4 w-4 text-emerald-300 shrink-0" />
          <span>
            {physics.arrivedStationName.toUpperCase()} ({physics.arrivedStationCode}) · Station Arrived — Press [F] to Open Doors
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleDoors();
            }}
            className="ml-1 rounded bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
          >
            Open Doors [F]
          </button>
        </div>
      )}
      {isElectric && (!physics.pantographRaised || !physics.vcbClosed) && !physics.vcbTrippedWarning && (
        <div
          data-testid="power-cutoff-banner"
          className="rounded border border-red-500/85 bg-[#2A0E12]/94 px-4 py-1 text-xs font-bold text-red-200 font-mono-num"
        >
          NO TRACTION POWER (0 kN) · {!physics.pantographRaised ? 'RAISE PANTOGRAPH [P]' : 'CLOSE VCB [V]'} TO ENABLE THROTTLE
        </div>
      )}
      {physics.vcbTrippedWarning && (
        <div className="rounded border border-red-500 bg-[#2A0E12]/95 px-4 py-1 text-xs font-bold text-red-200 font-mono-num">
          VCB TRIPPED IN NEUTRAL SECTION · PRESS [V] AFTER CLEARING TO RE-CLOSE
        </div>
      )}
      {physics.neutralSectionWarning && !physics.vcbTrippedWarning && (
        <div className="rounded border border-amber-500 bg-[#251A09]/95 px-4 py-1 text-xs font-bold text-amber-200 font-mono-num">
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
      {(physics.kavachState === 'BRAKE_INTERVENTION' || physics.kavachState === 'SPAD_TRIP') && (
        <div className="rounded border border-red-500 bg-[#2A0E12]/95 px-4 py-1 text-xs font-bold text-red-200 font-mono-num">
          KAVACH ATP · {physics.kavachMessage}
        </div>
      )}
    </div>
  );

  // =========================================================================
  // CAMERA 1 — REFERENCE IMAGE 1 (Clean Unobstructed 3D Loco Pilot Cab HUD)
  // =========================================================================
  if (cameraMode === 1) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none select-none">
        {/* Top-Left Minimal Translucent Header Strip matching Reference Image 1 */}
        <div className="fixed top-3.5 left-4 rounded-md bg-[#0E131B]/72 px-3.5 py-2 pointer-events-auto">
          <div className="flex items-center gap-2 text-sm font-bold tracking-wide text-white">
            <TrainFront className="h-4 w-4 text-slate-200 shrink-0" />
            <span>
              ROUTE: {corridor.origin.name.toUpperCase()} ({corridor.origin.code}) →{' '}
              {corridor.destination.name.toUpperCase()} ({corridor.destination.code})
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-200 font-mono-num">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-300" />
              {currentClock}
            </span>
            <span className="text-slate-500">|</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-300" />
              {physics.nextStationName.toUpperCase()} - {formatDist(physics.nextStationDistM)} (ETA {etaClock})
            </span>
            <span className="text-slate-500">|</span>
            <span className="text-emerald-300 font-bold">
              <span data-testid="hud-speed">{Math.round(physics.speedKmh)}</span> km/h ·{' '}
              <span data-testid="hud-notch">N{physics.throttleNotch}</span>
            </span>
          </div>
        </div>

        {/* Top-Right Green FPS + ON TIME + Subtle Utility Strip matching Reference Image 1 */}
        <div className="fixed top-3.5 right-4 flex flex-col items-end gap-1.5">
          <div className="rounded-md bg-[#0E131B]/72 px-3 py-1.5 text-right font-mono-num pointer-events-auto">
            <div className="flex items-center justify-end gap-1.5 text-sm font-bold text-emerald-400">
              <Signal className="h-4 w-4" />
              <span>{fps} FPS</span>
            </div>
            <div className="text-xs font-bold text-emerald-400 tracking-wide">
              {physics.kavachState === 'NORMAL' || physics.kavachState === 'STANDBY'
                ? 'ON TIME'
                : physics.kavachState.replace('_', ' ')}
            </div>
          </div>
          {UtilityButtons}
          {QuickControlsPopover}
        </div>

        {SafetyAlertBanner}

        {/* Bottom-Center Compact Keybind Legend Strip matching Reference Image 1 */}
        <div className="fixed bottom-2.5 left-0 right-0 flex justify-center px-3 pointer-events-none">
          <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded border border-slate-600/40 bg-[#0D1117]/84 px-4 py-1.5 text-xs text-slate-200 pointer-events-auto">
            {[
              ['W/S', 'Throttle'],
              ['A/D', 'Train Brake'],
              ['Space', 'Horn'],
              ['P', 'Pantograph'],
              ['V', 'VCB'],
              ['C', 'Camera'],
            ].map(([k, label]) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-500/70 bg-[#1B222C] px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-white">
                  {k}
                </kbd>
                <span className="text-slate-200 font-medium">{label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CAMERA 4 — REFERENCE IMAGE 3 (Station / Platform View & Stop Marker Gauge)
  // =========================================================================
  if (cameraMode === 4) {
    // Clamp stop marker delta (-120m .. +120m) onto 0..100% progress track (50% = dead-center green STOP MARKER)
    const clampedDelta = Math.max(-120, Math.min(120, physics.nearestStopDeltaM));
    const markerPct = 50 - (clampedDelta / 120) * 46;
    const distAbs = Math.abs(Math.round(physics.nearestStopDeltaM));
    const isAligned = distAbs <= 25;
    const coachCategoryTag =
      loco.isFixedConsist
        ? loco.classCode
        : `${rakeConfig.consistCount} ${coach.id.startsWith('lhb') ? 'LHB' : coach.id.startsWith('icf') ? 'ICF' : 'FRT'}`;

    return (
      <div className="fixed inset-0 z-20 pointer-events-none select-none">
        {/* Top-Left Translucent Dark-Slate Station Task Card (Reference Image 3!) */}
        <div className={`fixed top-4 left-4 min-w-[310px] px-4 py-3 font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
          <div className="font-bold text-white text-[13px]">
            STATION: {physics.nearestStopStationName.toUpperCase()} ({physics.nearestStopStationCode}) | PLATFORM 1
          </div>
          <div className="mt-1 text-slate-200">
            TASK:{' '}
            <span className="font-bold text-amber-300">
              {physics.doorsOpen
                ? `BOARDING · NEXT: ${physics.nextStationName.toUpperCase()}`
                : isAligned && physics.speedKmh < 0.5
                  ? 'PRESS [F] TO OPEN DOORS'
                  : 'STOP AT DESIGNATED MARKER'}
            </span>
          </div>
          <div className="mt-1 text-slate-200">
            DISTANCE TO STOP: <span className="font-bold text-white">{isAligned ? `ALIGNED (${distAbs}m)` : `${distAbs}m`}</span>
          </div>
          <div className="mt-1 text-slate-200">
            SPEED:{' '}
            <span data-testid="hud-speed" className="font-bold text-white">
              {Math.round(physics.speedKmh)}
            </span>{' '}
            km/h (LIMIT: {Math.min(30, physics.lineSpeedLimitKmh)})
          </div>
          <div className="mt-1 text-slate-300">
            TIME: {currentClock} (ON TIME)
          </div>
        </div>

        {/* Top-Right Translucent Dark-Slate Platform Camera & Doors Card (Reference Image 3!) */}
        <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
          <div className={`min-w-[270px] px-4 py-3 text-right font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
            <div className="font-bold text-white text-[13px]">{CAMERA_TITLES[4]}</div>
            <div className="mt-1 text-emerald-400 font-bold">{fps} FPS</div>
            <div className="mt-1 text-slate-200">WEATHER: {WEATHER_LABELS[environment.weather]}</div>
            <div className="mt-1">
              DOORS:{' '}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleDoors();
                }}
                className={`font-bold underline decoration-dotted ${
                  physics.doorsOpen
                    ? 'text-emerald-400'
                    : physics.stationArrived
                      ? 'text-sky-300'
                      : 'text-amber-300'
                }`}
              >
                {physics.doorsOpen
                  ? 'OPEN (UNLOCKED)'
                  : physics.stationArrived
                    ? 'READY · PRESS [F]'
                    : 'CLOSED (LOCK)'}
              </button>
            </div>
            <div className="mt-1 text-slate-200">COACH COUNT: {coachCategoryTag}</div>
          </div>
          {UtilityButtons}
          {QuickControlsPopover}
        </div>

        {SafetyAlertBanner}

        {/* Bottom Dock matching Reference Image 3: Telemetry + [---[ STOP MARKER ]---] Alignment Bar + Keybinds */}
        <div className="fixed bottom-2.5 left-4 right-4 flex flex-col items-center gap-1.5 pointer-events-none">
          <div className={`w-full max-w-[920px] grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-4 px-4 py-2.5 font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
            {/* Left Traction & Brake Readout */}
            <div className="space-y-1">
              <div>
                REVERSER:{' '}
                <span className="font-bold text-amber-300">
                  {physics.reverser === 1 ? 'FORWARD' : physics.reverser === -1 ? 'REVERSE' : 'NEUTRAL'}
                </span>
              </div>
              <div>
                THROTTLE:{' '}
                <span data-testid="hud-notch" className="font-bold text-emerald-400">
                  NOTCH {physics.throttleNotch}
                </span>{' '}
                ({physics.throttleNotch === 0 ? 'COASTING' : `${Math.round((physics.throttleNotch / 8) * 100)}%`}) | A-9:{' '}
                <span className="font-bold text-red-300">{Math.round(physics.trainBrakeA9 * 100)}%</span>
              </div>
              <div className="text-slate-300">
                BRAKES: BP: {physics.brakePipeFrontKgCm2.toFixed(1)} kg/cm² | FP: {physics.feedPipeKgCm2.toFixed(1)} kg/cm² | BC:{' '}
                {physics.brakeCylinderKgCm2.toFixed(1)} kg/cm²
              </div>
            </div>

            {/* Right Stop Marker Alignment Gauge (Red-Amber-Green-Amber-Red matching Reference Image 3!) */}
            <div className="flex flex-col justify-center">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-bold text-amber-300 tracking-wide">[---[ STOP MARKER ]---]</span>
                <span className={isAligned ? 'font-bold text-emerald-400' : 'text-slate-200'}>
                  {isAligned ? 'STOPPED ON MARK' : `${distAbs}m remaining`}
                </span>
              </div>
              <div className="relative h-4 w-full overflow-hidden rounded border border-slate-500/80 bg-[#0B0F15] flex">
                <div className="h-full w-[22%] bg-[#B91C1C]" />
                <div className="h-full w-[20%] bg-[#D97706]" />
                <div className="h-full w-[16%] bg-[#16A34A]" />
                <div className="h-full w-[20%] bg-[#D97706]" />
                <div className="h-full w-[22%] bg-[#B91C1C]" />
                {/* Live Sliding Yellow Alignment Marker */}
                <div
                  className="absolute top-0 bottom-0 w-1.5 bg-yellow-300 shadow-[0_0_8px_#FACC15]"
                  style={{ left: `calc(${markerPct.toFixed(1)}% - 3px)` }}
                />
              </div>
            </div>
          </div>

          {/* Compact Bottom Keybind Bar with [F] Passenger Doors */}
          <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded border border-slate-600/45 bg-[#0F141D]/86 px-4 py-1 text-[11px] font-mono-num text-slate-200 pointer-events-auto">
            <span>[W/S] Throttle</span>
            <span>[A/D] Train Brake</span>
            <span>[Space] Horn</span>
            <span>[C] Camera</span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                toggleDoors();
              }}
              className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200"
            >
              <DoorOpen className="h-3.5 w-3.5" />
              [F] Passenger Doors
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CAMERA 2 / 3 / 5 — REFERENCE IMAGE 2 (4-Corner Translucent Dark-Slate HUD)
  // =========================================================================
  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* TOP-LEFT CORNER PANEL (Route, Train No & Name, Speed + Limit, Next Station, Time — Image 2!) */}
      <div className={`fixed top-4 left-4 min-w-[325px] px-4 py-3 font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
        <div className="font-bold text-white text-[13px]">
          ROUTE: {corridor.origin.name.toUpperCase()} ({corridor.origin.code}) →{' '}
          {corridor.destination.name.toUpperCase()} ({corridor.destination.code})
        </div>
        <div className="mt-1 text-slate-200">
          TRAIN: <span className="font-bold text-amber-300">{identity.trainNumber} {identity.trainName}</span>
        </div>
        <div className="mt-1 text-slate-100">
          SPEED:{' '}
          <span data-testid="hud-speed" className="text-sm font-bold text-white">
            {Math.round(physics.speedKmh)}
          </span>{' '}
          km/h (LIMIT: {physics.lineSpeedLimitKmh})
        </div>
        <div className="mt-1 text-slate-200">
          NEXT: {physics.nextStationName.toUpperCase()} - {formatDist(physics.nextStationDistM)} (ETA {etaClock})
        </div>
        <div className="mt-1 text-slate-300">
          TIME: {currentClock} (ON TIME)
        </div>
      </div>

      {/* TOP-RIGHT CORNER PANEL (Camera Mode, FPS, Weather, Pantograph, VCB + Utility Strip — Image 2!) */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className={`min-w-[270px] px-4 py-3 text-right font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
          <div className="font-bold text-white text-[13px]">CAMERA: {CAMERA_TITLES[cameraMode]}</div>
          <div className="mt-1 font-bold text-emerald-400">{fps} FPS</div>
          <div className="mt-1 text-slate-200">WEATHER: {WEATHER_LABELS[environment.weather]}</div>
          {isElectric ? (
            <>
              <div className="mt-1">
                PANTOGRAPH:{' '}
                <span className={physics.pantographRaised ? 'font-bold text-emerald-400' : 'font-bold text-amber-400'}>
                  {physics.pantographRaised ? 'RAISED (25.2 kV)' : 'LOWERED'}
                </span>
              </div>
              <div className="mt-1">
                VCB:{' '}
                <span className={physics.vcbClosed ? 'font-bold text-emerald-400' : 'font-bold text-red-400'}>
                  {physics.vcbClosed ? 'CLOSED' : 'OPEN'}
                </span>
              </div>
            </>
          ) : (
            <div className="mt-1 text-amber-300 font-bold">
              PRIME MOVER: {Math.round(physics.dieselRpm)} RPM ({loco.classCode})
            </div>
          )}
        </div>
        {UtilityButtons}
        {QuickControlsPopover}
      </div>

      {SafetyAlertBanner}

      {/* BOTTOM-LEFT CORNER PANEL (Reverser, Throttle Notch % | TE kN, A-9/SA-9, BP/FP/BC — Image 2!) */}
      <div className={`fixed bottom-10 left-4 min-w-[365px] px-4 py-2.5 font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
        <div className="flex items-center justify-between gap-3">
          <span>
            REVERSER:{' '}
            <span className="font-bold text-amber-300">
              {physics.reverser === 1 ? 'FORWARD' : physics.reverser === -1 ? 'REVERSE' : 'NEUTRAL'}
            </span>
          </span>
          <span className="text-[11px] text-slate-400">{loco.classCode} #{identity.locoRoadNumber}</span>
        </div>
        <div className="mt-1 text-slate-100">
          THROTTLE:{' '}
          <span data-testid="hud-notch" className="font-bold text-emerald-400">
            NOTCH {physics.throttleNotch}
          </span>{' '}
          ({Math.round((physics.throttleNotch / 8) * 100)}%) | TRACTIVE EFFORT:{' '}
          <span className="font-bold text-sky-300">{Math.round(physics.tractiveEffortKn)} kN</span>
        </div>
        <div className="mt-1 text-slate-200">
          BRAKES: A-9 ({Math.round(physics.trainBrakeA9 * 100)}%) | SA-9 ({Math.round(physics.locoBrakeSA9 * 100)}%)
        </div>
        <div className="mt-1 text-slate-300">
          BP: {physics.brakePipeFrontKgCm2.toFixed(1)} kg/cm² | FP: {physics.feedPipeKgCm2.toFixed(1)} kg/cm² | BC:{' '}
          {physics.brakeCylinderKgCm2.toFixed(1)} kg/cm²
        </div>
      </div>

      {/* BOTTOM-RIGHT CORNER PANEL (Live SVG Elevation Gradient Profile + 4-Aspect Next Signal — Image 2!) */}
      <div className={`fixed bottom-10 right-4 flex items-center gap-3.5 px-4 py-2.5 font-mono-num text-xs text-slate-100 ${slatePanelClass}`}>
        {/* Elevation Gradient SVG Graph */}
        <div>
          <div className="flex items-center justify-between text-[10px] text-slate-300 mb-1">
            <span className="font-bold">ELEVATION PROFILE</span>
            <span className="text-amber-300 font-bold">{physics.gradientLabel}</span>
          </div>
          <svg
            width={elevationGraph.w}
            height={elevationGraph.h}
            viewBox={`0 0 ${elevationGraph.w} ${elevationGraph.h}`}
            aria-label="Route Elevation Gradient Profile"
            className="rounded border border-slate-600/50 bg-[#0B1017]"
          >
            <line
              x1="0"
              y1={elevationGraph.h * 0.55}
              x2={elevationGraph.w}
              y2={elevationGraph.h * 0.55}
              stroke="#334155"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <polygon points={elevationGraph.polygon} fill="rgba(56, 189, 248, 0.22)" />
            <polyline
              points={elevationGraph.polyline}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Current train position indicator at 15% along profile */}
            <line x1="14" y1="0" x2="14" y2={elevationGraph.h} stroke="#F59E0B" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Next 4-Aspect Signal Indicator & Distance */}
        <div className="flex items-center gap-2.5 border-l border-slate-600/50 pl-3">
          <div
            aria-label={`Next Signal ${physics.nextSignalAspect}`}
            className="flex flex-col items-center gap-1 rounded border border-slate-600 bg-[#070A0F] px-1.5 py-1.5"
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
          <div>
            <div className="text-[10px] text-slate-400">NEXT SIGNAL</div>
            <div className="text-sm font-bold text-white">{formatDist(physics.nextSignalDistM)}</div>
            <div className="text-[10px] font-bold text-amber-300">
              {physics.nextSignalAspect.replace('_', ' ')} ({physics.kavachTargetSpeedKmh})
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER COMPACT KEYBIND STRIP */}
      <div className="fixed bottom-2 left-0 right-0 flex justify-center px-3 pointer-events-none">
        <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded border border-slate-600/40 bg-[#0E131B]/82 px-4 py-1 text-[11px] font-mono-num text-slate-200 pointer-events-auto">
          <span>[W/S] Throttle</span>
          <span>[A/D] Train Brake</span>
          <span>[Space] Horn</span>
          <span>[P] Panto</span>
          <span>[V] VCB</span>
          <span>[C / 1–5] Camera</span>
          <span>[F1] HUD</span>
        </div>
      </div>
    </div>
  );
};
