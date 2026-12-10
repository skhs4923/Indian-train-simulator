import { RakeConfig } from '../data/rollingStock';
import {
  FloatingOriginState,
  RouteCorridor,
  buildRouteCorridor,
} from './routeEngine';
import {
  TrainPhysicsState,
  WeatherMode,
  createInitialPhysicsState,
} from './physics';

export type AppScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraViewMode = 1 | 2 | 3 | 4 | 5;

export interface SimEnvironment {
  timeOfDayHours: number; // 0..24 (default 7.8 golden morning)
  weather: WeatherMode;
  audioMuted: boolean;
  hudVisible: boolean;
}

export interface RunSummarySnapshot {
  originName: string;
  destinationName: string;
  locoName: string;
  distanceKm: number;
  elapsedSec: number;
  maxSpeedKmh: number;
  stationsPassed: number;
  spadCount: number;
  overspeedSeconds: number;
  outcome: 'ARRIVED' | 'SPAD_HALT';
}

export interface SimRuntimeBus {
  rakeConfig: RakeConfig;
  corridor: RouteCorridor;
  physics: TrainPhysicsState;
  floatingOrigin: FloatingOriginState;
  environment: SimEnvironment;
  cameraMode: CameraViewMode;
  screenState: AppScreenState;
  sceneRevision: number;
  summary: RunSummarySnapshot | null;
}

const DEFAULT_RAKE: RakeConfig = {
  locoId: 'wap7',
  liveryId: 'wap7_gzb',
  coachId: 'lhb_rajdhani',
  consistCount: 16,
  pushPullRearLoco: false,
};

const DEFAULT_CORRIDOR = buildRouteCorridor('CSMT', 'PUNE');

// Mutable high-frequency simulation bus read at 60 FPS inside R3F useFrame without triggering React re-renders
export const simBus: SimRuntimeBus = {
  rakeConfig: { ...DEFAULT_RAKE },
  corridor: DEFAULT_CORRIDOR,
  physics: createInitialPhysicsState(DEFAULT_RAKE, DEFAULT_CORRIDOR),
  floatingOrigin: { originX: 0, originY: DEFAULT_CORRIDOR.origin.elevationM, originZ: 0, shiftCount: 0 },
  environment: {
    timeOfDayHours: 8.2, // Warm golden morning Indian sunshine
    weather: 'clear',
    audioMuted: false,
    hudVisible: true,
  },
  cameraMode: 2, // Start with iconic exterior chase view on title; switches smoothly to 1-5 in play
  screenState: 'title',
  sceneRevision: 1,
  summary: null,
};

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeSim(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySimListeners(): void {
  for (const fn of listeners) fn();
}

export function applyNewSession(
  rakeConfig: RakeConfig,
  originCode: string,
  destCode: string,
  envPatch?: Partial<SimEnvironment>
): void {
  const corridor = buildRouteCorridor(originCode, destCode);
  simBus.rakeConfig = { ...rakeConfig };
  simBus.corridor = corridor;
  simBus.physics = createInitialPhysicsState(rakeConfig, corridor);
  simBus.floatingOrigin = {
    originX: 0,
    originY: corridor.origin.elevationM,
    originZ: 0,
    shiftCount: 0,
  };
  if (envPatch) {
    simBus.environment = { ...simBus.environment, ...envPatch };
  }
  simBus.summary = null;
  simBus.sceneRevision += 1;
  notifySimListeners();
}
