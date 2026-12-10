import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCOMOTIVES, RakeConfig, computeRakeTotalMassTonnes } from '../data/rollingStock';
import { buildRouteCorridor } from './routeEngine';
import {
  createInitialPhysicsState,
  getWeatherAdhesionCoefficient,
  stepTrainPhysics,
} from './physics';

test('rolling stock catalog contains all requested Indian Railways locomotive classes and valid consist masses', () => {
  const ids = new Set(LOCOMOTIVES.map((l) => l.id));
  for (const required of ['wap7', 'wap5', 'wap4', 'wag9', 'wag12b', 'wag7', 'wam4', 'wdp4d', 'wdg4g', 'wdm3a', 'wdg3a', 'vandebharat', 'mumbai_emu', 'memu']) {
    assert.ok(ids.has(required), `Missing locomotive ${required}`);
  }
  const heavyFreight = computeRakeTotalMassTonnes({
    locoId: 'wag12b',
    liveryId: 'wag12b_mhep',
    coachId: 'boxnhl',
    consistCount: 58,
    pushPullRearLoco: false,
  });
  assert.ok(heavyFreight.totalMassTonnes > 4800);
  assert.equal(heavyFreight.totalVehicles, 59);
});

test('train accelerates when brakes released and throttle notched up, and twin-pipe BP propagates slower on 58-wagon freight', () => {
  const corridor = buildRouteCorridor('NDLS', 'CNB');
  const passengerCfg: RakeConfig = {
    locoId: 'wap7',
    liveryId: 'wap7_gzb',
    coachId: 'lhb_rajdhani',
    consistCount: 16,
    pushPullRearLoco: false,
  };
  let state = createInitialPhysicsState(passengerCfg, corridor);
  state.trainBrakeA9 = 0;
  state.throttleNotch = 7;

  for (let i = 0; i < 320; i++) {
    state = stepTrainPhysics(state, 0.05, passengerCfg, corridor, 'clear');
  }
  assert.ok(state.speedKmh > 18, `Expected passenger train speed > 18 km/h, got ${state.speedKmh}`);
  assert.ok(state.distanceM > 30);
  assert.ok(state.brakePipeFrontKgCm2 > 4.9);

  // Now apply full service brake on 58-wagon heavy freight and verify rear BP lags front BP
  const freightCfg: RakeConfig = {
    locoId: 'wag12b',
    liveryId: 'wag12b_mhep',
    coachId: 'boxnhl',
    consistCount: 58,
    pushPullRearLoco: false,
  };
  let fState = createInitialPhysicsState(freightCfg, corridor);
  fState.brakePipeFrontKgCm2 = 5.0;
  fState.brakePipeRearKgCm2 = 5.0;
  fState.trainBrakeA9 = 1.0;
  for (let i = 0; i < 20; i++) {
    fState = stepTrainPhysics(fState, 0.05, freightCfg, corridor, 'clear');
  }
  assert.ok(
    fState.brakePipeFrontKgCm2 < fState.brakePipeRearKgCm2 - 0.15,
    `Expected rear BP (${fState.brakePipeRearKgCm2}) to lag front BP (${fState.brakePipeFrontKgCm2})`
  );
});

test('sander increases monsoon adhesion and OHE neutral section trips VCB if left closed', () => {
  const rainNoSand = getWeatherAdhesionCoefficient('monsoon', false);
  const rainWithSand = getWeatherAdhesionCoefficient('monsoon', true);
  assert.ok(rainWithSand > rainNoSand + 0.08);

  const corridor = buildRouteCorridor('NDLS', 'CNB');
  const ns = corridor.neutralSections[0];
  const cfg: RakeConfig = {
    locoId: 'wap7',
    liveryId: 'wap7_gzb',
    coachId: 'lhb_rajdhani',
    consistCount: 12,
    pushPullRearLoco: false,
  };
  let state = createInitialPhysicsState(cfg, corridor);
  state.distanceM = ns.startM + 5;
  state.vcbClosed = true;
  state.throttleNotch = 4;
  state = stepTrainPhysics(state, 0.05, cfg, corridor, 'clear');
  assert.equal(state.vcbClosed, false);
  assert.equal(state.vcbTrippedWarning, true);
});

test('Kavach ATP triggers brake intervention when overspeeding above ceiling', () => {
  const corridor = buildRouteCorridor('CSMT', 'PUNE');
  const cfg: RakeConfig = {
    locoId: 'wap5',
    liveryId: 'wap5_aero_gzb',
    coachId: 'lhb_shatabdi',
    consistCount: 12,
    pushPullRearLoco: false,
  };
  let state = createInitialPhysicsState(cfg, corridor);
  state.trainBrakeA9 = 0;
  state.speedMs = 40; // 144 km/h in 80 km/h station zone
  state = stepTrainPhysics(state, 0.05, cfg, corridor, 'clear');
  assert.equal(state.kavachState, 'BRAKE_INTERVENTION');
  assert.ok(state.brakingForceKn > 100);
});
