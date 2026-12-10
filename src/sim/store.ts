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
  timeOfDayHours: number; // 0..24 (default 14.4 bright afternoon)
  weather: WeatherMode;
  audioMuted: boolean;
  masterVolume: number; // 0..1 (default 0.25 to prevent audio clipping)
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
  fps: number;
  summary: RunSummarySnapshot | null;
}

const DEFAULT_RAKE: RakeConfig = {
  locoId: 'wap7',
  liveryId: 'wap7_gzb',
  coachId: 'lhb_rajdhani',
  consistCount: 16,
  pushPullRearLoco: false,
};

const DEFAULT_CORRIDOR = buildRouteCorridor('NDLS', 'AGC');

export function getTrainServiceIdentity(rake: RakeConfig, corridor: RouteCorridor): {
  trainNumber: string;
  trainName: string;
  locoRoadNumber: string;
} {
  if (rake.locoId === 'vandebharat') {
    return { trainNumber: '22436', trainName: 'VANDE BHARAT EXPRESS', locoRoadNumber: 'VB-2019' };
  }
  if (rake.locoId === 'mumbai_emu') {
    return { trainNumber: '90412', trainName: 'MUMBAI FAST LOCAL', locoRoadNumber: 'EMU-4012' };
  }
  if (rake.locoId === 'memu') {
    return { trainNumber: '64102', trainName: 'MAINLINE MEMU EXPRESS', locoRoadNumber: 'MEMU-812' };
  }
  if (rake.coachId === 'boxnhl' || rake.coachId === 'bcn' || rake.coachId === 'btpn' || rake.coachId === 'blcs') {
    return {
      trainNumber: 'FRT-4802',
      trainName: `${corridor.origin.code}–${corridor.destination.code} HEAVY FREIGHT`,
      locoRoadNumber: rake.locoId === 'wag12b' ? '60027' : '31405',
    };
  }
  if (rake.coachId === 'lhb_shatabdi') {
    return { trainNumber: '12002', trainName: 'SHATABDI EXPRESS', locoRoadNumber: '30215' };
  }
  if (rake.coachId === 'lhb_humsafar') {
    return { trainNumber: '12595', trainName: 'HUMSAFAR EXPRESS', locoRoadNumber: '30428' };
  }
  if (rake.coachId === 'lhb_garibrath') {
    return { trainNumber: '12909', trainName: 'GARIB RATH EXPRESS', locoRoadNumber: '30318' };
  }
  return {
    trainNumber: corridor.origin.code === 'NDLS' && corridor.destination.code === 'HWH' ? '12302' : '12952',
    trainName: 'RAJDHANI EXPRESS',
    locoRoadNumber: rake.locoId === 'wap7' ? '30215' : rake.locoId === 'wap5' ? '30042' : '40218',
  };
}

// Mutable high-frequency simulation bus read at 60 FPS inside R3F useFrame without triggering React re-renders
export const simBus: SimRuntimeBus = {
  rakeConfig: { ...DEFAULT_RAKE },
  corridor: DEFAULT_CORRIDOR,
  physics: createInitialPhysicsState(DEFAULT_RAKE, DEFAULT_CORRIDOR),
  floatingOrigin: { originX: 0, originY: DEFAULT_CORRIDOR.origin.elevationM, originZ: 0, shiftCount: 0 },
  environment: {
    timeOfDayHours: 14.4, // Crisp bright Indian afternoon daylight matching reference views
    weather: 'clear',
    audioMuted: false,
    masterVolume: 0.25,
    hudVisible: true,
  },
  cameraMode: 2, // Start with iconic exterior chase view on title; switches smoothly to 1-5 in play
  screenState: 'title',
  sceneRevision: 1,
  fps: 60,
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
