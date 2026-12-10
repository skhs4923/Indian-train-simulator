import React, { useCallback, useEffect, useState } from 'react';
import { RakeConfig, getLocoById } from './data/rollingStock';
import {
  WeatherMode,
  hasElectricTractionPower,
  isElectricLoco,
  toggleDoorsAtStation,
} from './sim/physics';
import {
  CameraViewMode,
  applyNewSession,
  notifySimListeners,
  simBus,
  subscribeSim,
} from './sim/store';
import { TrainScene } from './three/TrainScene';
import { TitleOverlay } from './components/TitleOverlay';
import { LocoPilotHUD } from './components/LocoPilotHUD';
import { ConfiguratorModal } from './components/ConfiguratorModal';
import { HelpModal } from './components/HelpModal';
import { PauseModal } from './components/PauseModal';
import { RunSummaryModal } from './components/RunSummaryModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { soundEngine } from './audio/soundEngine';

export default function App() {
  // Throttled tick from simBus (<= 8 Hz) to refresh HUD readouts without unmounting 3D canvas
  const [, setHudTick] = useState(0);
  const [configOpen, setConfigOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    document.body.dataset.state = simBus.screenState;
    const unsub = subscribeSim(() => {
      document.body.dataset.state = simBus.screenState;
      setHudTick((n) => (n + 1) % 100000);
    });
    return unsub;
  }, []);

  const startDriving = useCallback(() => {
    soundEngine.unlock();
    setConfigOpen(false);
    setHelpOpen(false);
    simBus.screenState = 'playing';
    simBus.cameraMode = 1; // Enter directly into 3D Loco Pilot Cab view on departure (switchable 1-5)
    document.body.dataset.state = 'playing';
    notifySimListeners();
  }, []);

  // Support ?autostart=1 query param for instant start & automated visual testing
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      simBus.screenState = 'playing';
      simBus.cameraMode = 2; // Exterior chase view shows full train, station & tracks immediately
      document.body.dataset.state = 'playing';
      notifySimListeners();
    }
  }, []);

  const handleApplyAndDepart = useCallback(
    (
      rake: RakeConfig,
      originCode: string,
      destCode: string,
      timeOfDayHours: number,
      weather: WeatherMode
    ) => {
      soundEngine.unlock();
      applyNewSession(rake, originCode, destCode, { timeOfDayHours, weather });
      setConfigOpen(false);
      simBus.screenState = 'playing';
      simBus.cameraMode = 2;
      document.body.dataset.state = 'playing';
      notifySimListeners();
    },
    []
  );

  const handleRestart = useCallback(() => {
    applyNewSession(
      simBus.rakeConfig,
      simBus.corridor.origin.code,
      simBus.corridor.destination.code
    );
    simBus.screenState = 'playing';
    document.body.dataset.state = 'playing';
    notifySimListeners();
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Complete Windows Desktop Keyboard Controller
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore keyboard shortcuts when typing inside search input
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();

      // Title screen Start handshake via Enter or Space
      if (simBus.screenState === 'title' && !configOpen && !helpOpen) {
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startDriving();
          return;
        }
      }

      if (e.key === 'F1') {
        e.preventDefault();
        simBus.environment.hudVisible = !simBus.environment.hudVisible;
        notifySimListeners();
        return;
      }

      if (key === 'h') {
        e.preventDefault();
        setHelpOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (helpOpen) {
          setHelpOpen(false);
        } else if (configOpen) {
          setConfigOpen(false);
        } else if (simBus.screenState === 'playing') {
          simBus.screenState = 'paused';
          document.body.dataset.state = 'paused';
          notifySimListeners();
        } else if (simBus.screenState === 'paused') {
          simBus.screenState = 'playing';
          document.body.dataset.state = 'playing';
          notifySimListeners();
        }
        return;
      }

      if (simBus.screenState !== 'playing' || configOpen || helpOpen) return;

      soundEngine.unlock();
      const p = simBus.physics;
      const loco = getLocoById(simBus.rakeConfig.locoId);

      switch (key) {
        case 'w':
          if (!hasElectricTractionPower(p, loco)) {
            p.tractiveEffortKn = 0;
            p.throttleFraction = 0;
            p.electricPowerCut = true;
            soundEngine.playClickTone(210, 0.06);
            notifySimListeners();
            break;
          }
          if (p.throttleNotch < 8) {
            p.throttleNotch += 1;
            soundEngine.playClickTone(480 + p.throttleNotch * 28, 0.045);
            notifySimListeners();
          }
          break;
        case 's':
          if (p.throttleNotch > 0) {
            p.throttleNotch -= 1;
            soundEngine.playClickTone(380 + p.throttleNotch * 20, 0.045);
            notifySimListeners();
          }
          break;
        case 'a':
          p.trainBrakeA9 = Math.min(1, Number((p.trainBrakeA9 + 0.12).toFixed(2)));
          soundEngine.playAirBrakeHiss(0.45);
          notifySimListeners();
          break;
        case 'd':
          p.trainBrakeA9 = Math.max(0, Number((p.trainBrakeA9 - 0.14).toFixed(2)));
          notifySimListeners();
          break;
        case 'q':
          p.locoBrakeSA9 = Math.min(1, Number((p.locoBrakeSA9 + 0.2).toFixed(2)));
          soundEngine.playAirBrakeHiss(0.3);
          notifySimListeners();
          break;
        case 'e':
          p.locoBrakeSA9 = Math.max(0, Number((p.locoBrakeSA9 - 0.2).toFixed(2)));
          notifySimListeners();
          break;
        case 'backspace':
          e.preventDefault();
          p.throttleNotch = 0;
          p.trainBrakeA9 = 1.2;
          soundEngine.playAirBrakeHiss(0.95);
          notifySimListeners();
          break;
        case 'r':
          p.reverser = (p.reverser === 1 ? 0 : p.reverser === 0 ? -1 : 1) as -1 | 0 | 1;
          soundEngine.playClickTone(520, 0.05);
          notifySimListeners();
          break;
        case 'f':
          // Passenger Doors unlock/toggle & advance route target when arrived at platform STOP MARKER
          if (p.speedKmh < 5) {
            simBus.physics = toggleDoorsAtStation(p, simBus.corridor);
            soundEngine.playClickTone(simBus.physics.doorsOpen ? 640 : 420, 0.08);
            notifySimListeners();
          }
          break;
        case 'p':
          p.pantographRaised = !p.pantographRaised;
          if (!p.pantographRaised) {
            p.vcbClosed = false;
            if (isElectricLoco(loco)) {
              p.tractiveEffortKn = 0;
              p.throttleFraction = 0;
              p.electricPowerCut = true;
            }
          }
          soundEngine.playClickTone(620, 0.08);
          notifySimListeners();
          break;
        case 'v':
          if (p.pantographRaised) {
            p.vcbClosed = !p.vcbClosed;
            if (!p.vcbClosed && isElectricLoco(loco)) {
              p.tractiveEffortKn = 0;
              p.throttleFraction = 0;
              p.electricPowerCut = true;
            }
            soundEngine.playClickTone(290, 0.09);
            notifySimListeners();
          }
          break;
        case 'x':
          p.sanderActive = !p.sanderActive;
          notifySimListeners();
          break;
        case 'l':
          p.headlightMode = p.headlightMode === 'high' ? 'dim' : p.headlightMode === 'dim' ? 'off' : 'high';
          p.headlightOn = p.headlightMode !== 'off';
          soundEngine.playClickTone(680, 0.04);
          notifySimListeners();
          break;
        case 'm':
          p.markerLightsOn = !p.markerLightsOn;
          soundEngine.playClickTone(580, 0.04);
          notifySimListeners();
          break;
        case 'g':
          p.vcdAckTimeSec = p.elapsedSec;
          soundEngine.playClickTone(820, 0.04);
          notifySimListeners();
          break;
        case 'b':
          p.flasherOn = !p.flasherOn;
          p.bellActive = p.flasherOn;
          soundEngine.playClickTone(740, 0.05);
          notifySimListeners();
          break;
        case 'k':
          p.wipersOn = !p.wipersOn;
          notifySimListeners();
          break;
        case 'c': {
          const nextCam = ((simBus.cameraMode % 5) + 1) as CameraViewMode;
          simBus.cameraMode = nextCam;
          notifySimListeners();
          break;
        }
        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
          simBus.cameraMode = Number(key) as CameraViewMode;
          notifySimListeners();
          break;
        default:
          if (e.code === 'Space') {
            e.preventDefault();
            if (!p.hornActive) {
              p.hornActive = true;
              notifySimListeners();
            }
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && simBus.physics.hornActive) {
        simBus.physics.hornActive = false;
        notifySimListeners();
      }
    };

    const onWindowBlur = () => {
      simBus.physics.hornActive = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [configOpen, helpOpen, startDriving]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0B0E12]">
      {/* Isolated Full-Bleed 3D WebGL Viewport (Never unmounts on HUD state changes) */}
      <TrainScene sceneRevision={simBus.sceneRevision} />

      {/* Title Screen Overlay */}
      {simBus.screenState === 'title' && (
        <TitleOverlay
          onStart={startDriving}
          onOpenConfigurator={() => setConfigOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
        />
      )}

      {/* Active Loco Pilot HUD Overlay */}
      {simBus.screenState === 'playing' && (
        <LocoPilotHUD
          onPause={() => {
            simBus.screenState = 'paused';
            document.body.dataset.state = 'paused';
            notifySimListeners();
          }}
          onOpenHelp={() => setHelpOpen(true)}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* Pre-Trip & In-Game Rake & Pan-India Route Configurator */}
      <ConfiguratorModal
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        onApplyAndDepart={handleApplyAndDepart}
      />

      {/* Keyboard Controls Help Modal (H) */}
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      {/* Pause Modal (Esc) */}
      <PauseModal
        open={simBus.screenState === 'paused' && !configOpen && !helpOpen}
        onResume={() => {
          simBus.screenState = 'playing';
          document.body.dataset.state = 'playing';
          notifySimListeners();
        }}
        onRestart={handleRestart}
        onOpenConfigurator={() => setConfigOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onReturnTitle={() => {
          simBus.screenState = 'title';
          simBus.cameraMode = 2;
          document.body.dataset.state = 'title';
          notifySimListeners();
        }}
      />

      {/* Arrival / Run Summary Modal */}
      <RunSummaryModal
        summary={simBus.screenState === 'gameover' ? simBus.summary : null}
        onDriveAgain={handleRestart}
        onOpenConfigurator={() => setConfigOpen(true)}
      />

      {/* Offline PWA Status Indicator */}
      <OfflineIndicator />
    </main>
  );
}
