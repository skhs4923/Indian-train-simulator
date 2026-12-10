import {
  LocomotiveSpec,
  RakeConfig,
  computeRakeTotalMassTonnes,
  getCoachById,
  getLocoById,
} from '../data/rollingStock';
import {
  RouteCorridor,
  SignalAspect,
  evaluateSignalAspect,
  sampleTrack,
  signalAspectSpeedLimitKmh,
} from './routeEngine';

export type WeatherMode = 'clear' | 'monsoon' | 'fog';
export type ReverserMode = -1 | 0 | 1;
export type KavachState = 'STANDBY' | 'NORMAL' | 'OVERSPEED' | 'APPROACH_WARN' | 'BRAKE_INTERVENTION' | 'SPAD_TRIP';

export interface TrainPhysicsState {
  distanceM: number;
  speedMs: number;
  speedKmh: number;
  accelerationMs2: number;
  reverser: ReverserMode;
  throttleNotch: number; // 0..8
  throttleFraction: number; // smoothed 0..1
  trainBrakeA9: number; // 0 (release) .. 1 (full service), 1.2 (emergency)
  locoBrakeSA9: number; // 0 .. 1
  dynamicBrake: number; // 0 .. 1
  pantographRaised: boolean;
  pantographHeight: number; // animated 0..1
  vcbClosed: boolean;
  sanderActive: boolean;
  headlightOn: boolean;
  flasherOn: boolean;
  wipersOn: boolean;
  hornActive: boolean;
  bellActive: boolean;

  // Twin-pipe air brake pressures (kg/cm^2)
  feedPipeKgCm2: number; // nominal 6.0
  brakePipeFrontKgCm2: number; // nominal 5.0
  brakePipeRearKgCm2: number; // lags front along rake length
  brakeCylinderKgCm2: number; // 0..3.8

  // Traction & adhesion telemetry
  tractiveEffortKn: number;
  brakingForceKn: number;
  wheelSlip: boolean;
  dieselRpm: number; // 315..1050 for diesel locos
  exhaustDensity: number; // 0..1

  // Route & signaling telemetry
  grade: number;
  gradientLabel: string;
  curvature: number;
  lineSpeedLimitKmh: number;
  nextSignalAspect: SignalAspect;
  nextSignalDistM: number;
  nextSignalLabel: string;
  nextStationName: string;
  nextStationCode: string;
  nextStationDistM: number;
  etaSeconds: number;
  inNeutralSection: boolean;
  neutralSectionDistM: number;
  neutralSectionWarning: boolean;
  vcbTrippedWarning: boolean;
  approachingWhistleBoard: boolean;

  // Kavach ATP state
  kavachState: KavachState;
  kavachCeilingKmh: number;
  kavachTargetSpeedKmh: number;
  kavachMessage: string;

  // Run performance metrics
  elapsedSec: number;
  maxSpeedReachedKmh: number;
  stationsPassed: number;
  spadCount: number;
  overspeedSeconds: number;
  reachedDestination: boolean;
}

export function createInitialPhysicsState(
  config: RakeConfig,
  corridor: RouteCorridor
): TrainPhysicsState {
  const loco = getLocoById(config.locoId);
  const isElectric = loco.propulsion === 'electric' || loco.propulsion === 'emu';
  const nextStop = corridor.stops[1] ?? corridor.stops[0];
  const firstSignal = corridor.signals[0];

  return {
    distanceM: 0,
    speedMs: 0,
    speedKmh: 0,
    accelerationMs2: 0,
    reverser: 1,
    throttleNotch: 0,
    throttleFraction: 0,
    trainBrakeA9: 0.12, // light holding brake at platform
    locoBrakeSA9: 0,
    dynamicBrake: 0,
    pantographRaised: isElectric,
    pantographHeight: isElectric ? 1 : 0,
    vcbClosed: isElectric,
    sanderActive: false,
    headlightOn: true,
    flasherOn: false,
    wipersOn: false,
    hornActive: false,
    bellActive: false,

    feedPipeKgCm2: 6.0,
    brakePipeFrontKgCm2: 4.78,
    brakePipeRearKgCm2: 4.78,
    brakeCylinderKgCm2: 0.45,

    tractiveEffortKn: 0,
    brakingForceKn: 0,
    wheelSlip: false,
    dieselRpm: loco.propulsion === 'diesel' ? 315 : 0,
    exhaustDensity: loco.propulsion === 'diesel' ? 0.15 : 0,

    grade: 0,
    gradientLabel: 'LEVEL',
    curvature: 0,
    lineSpeedLimitKmh: corridor.maxLineSpeedKmh,
    nextSignalAspect: firstSignal ? firstSignal.baseAspect : 'GREEN',
    nextSignalDistM: firstSignal ? firstSignal.distanceM : 1200,
    nextSignalLabel: firstSignal ? firstSignal.label : 'STARTER',
    nextStationName: nextStop.station.name,
    nextStationCode: nextStop.station.code,
    nextStationDistM: nextStop.distanceM,
    etaSeconds: 0,
    inNeutralSection: false,
    neutralSectionDistM: corridor.neutralSections[0]?.startM ?? 99999,
    neutralSectionWarning: false,
    vcbTrippedWarning: false,
    approachingWhistleBoard: false,

    kavachState: 'NORMAL',
    kavachCeilingKmh: Math.min(loco.maxSpeedKmh, corridor.maxLineSpeedKmh),
    kavachTargetSpeedKmh: Math.min(loco.maxSpeedKmh, corridor.maxLineSpeedKmh),
    kavachMessage: 'KAVACH FS · ROUTE CLEAR',

    elapsedSec: 0,
    maxSpeedReachedKmh: 0,
    stationsPassed: 0,
    spadCount: 0,
    overspeedSeconds: 0,
    reachedDestination: false,
  };
}

export function getWeatherAdhesionCoefficient(weather: WeatherMode, sanderActive: boolean): number {
  const base = weather === 'clear' ? 0.34 : weather === 'fog' ? 0.25 : 0.175;
  return Math.min(0.42, base + (sanderActive ? 0.11 : 0));
}

export function computeLocomotiveMaxTractiveEffortKn(
  loco: LocomotiveSpec,
  speedMs: number,
  throttleFrac: number,
  pushPullRearLoco: boolean
): number {
  if (throttleFrac <= 0.001) return 0;
  const powerMultiplier = loco.isPushPullCapable && pushPullRearLoco ? 2.0 : 1.0;
  const powerWatts = loco.horsepower * 745.7 * 0.86 * powerMultiplier * throttleFrac;
  const maxStartingKn = loco.maxTractiveEffortKn * powerMultiplier * Math.pow(throttleFrac, 0.85);
  // Hyperbolic constant-power TE curve: F = P / v, capped at starting TE
  const v = Math.max(1.8, Math.abs(speedMs));
  const powerLimitedKn = powerWatts / (v * 1000);
  // Smooth speed governor near maxSpeedKmh
  const speedKmh = Math.abs(speedMs) * 3.6;
  const governorFactor =
    speedKmh >= loco.maxSpeedKmh + 4
      ? 0
      : speedKmh > loco.maxSpeedKmh - 6
        ? Math.max(0, (loco.maxSpeedKmh + 4 - speedKmh) / 10)
        : 1;
  return Math.min(maxStartingKn, powerLimitedKn) * governorFactor;
}

export function stepTrainPhysics(
  prev: TrainPhysicsState,
  dtRaw: number,
  config: RakeConfig,
  corridor: RouteCorridor,
  weather: WeatherMode
): TrainPhysicsState {
  const dt = Math.min(Math.max(dtRaw, 0), 0.05);
  if (dt <= 0) return prev;

  const loco = getLocoById(config.locoId);
  const coach = getCoachById(config.coachId);
  const massInfo = computeRakeTotalMassTonnes(config);
  const isElectric = loco.propulsion === 'electric' || loco.propulsion === 'emu';

  const next: TrainPhysicsState = { ...prev };
  next.elapsedSec += dt;

  // Animate pantograph height smoothly
  const targetPanto = isElectric && next.pantographRaised ? 1 : 0;
  next.pantographHeight += (targetPanto - next.pantographHeight) * Math.min(1, dt * 2.5);
  if (Math.abs(next.pantographHeight - targetPanto) < 0.01) next.pantographHeight = targetPanto;

  // Check Neutral Sections
  let inNeutral = false;
  let nextNsDist = 99999;
  for (const ns of corridor.neutralSections) {
    if (next.distanceM >= ns.startM && next.distanceM <= ns.endM) {
      inNeutral = true;
      nextNsDist = 0;
      break;
    }
    if (ns.startM > next.distanceM) {
      nextNsDist = ns.startM - next.distanceM;
      break;
    }
  }
  next.inNeutralSection = inNeutral;
  next.neutralSectionDistM = nextNsDist;
  next.neutralSectionWarning = isElectric && (inNeutral || (nextNsDist > 0 && nextNsDist < 550));

  // If electric loco enters neutral section with VCB closed under power, trip VCB automatically!
  if (isElectric && inNeutral && next.vcbClosed) {
    next.vcbClosed = false;
    next.vcbTrippedWarning = true;
  } else if (!inNeutral && next.vcbClosed) {
    next.vcbTrippedWarning = false;
  }

  // Smooth throttle response (diesels spool slower than 3-phase IGBT electrics)
  const targetThrottle = next.throttleNotch / 8;
  const spoolRate = loco.propulsion === 'diesel' ? 0.55 : 1.6;
  next.throttleFraction += (targetThrottle - next.throttleFraction) * Math.min(1, dt * spoolRate);
  if (Math.abs(next.throttleFraction - targetThrottle) < 0.005) next.throttleFraction = targetThrottle;

  // Diesel RPM & exhaust smoke density
  if (loco.propulsion === 'diesel') {
    const targetRpm = 315 + next.throttleFraction * 735;
    next.dieselRpm += (targetRpm - next.dieselRpm) * Math.min(1, dt * 1.4);
    const loadBoost = Math.max(0, targetThrottle - next.throttleFraction) * 0.6;
    next.exhaustDensity = Math.min(1, 0.12 + next.throttleFraction * 0.72 + loadBoost);
  } else {
    next.dieselRpm = 0;
    next.exhaustDensity = 0;
  }

  // Sample track geometry at front locomotive
  const track = sampleTrack(corridor, next.distanceM);
  next.grade = track.grade;
  next.gradientLabel = track.gradientLabel;
  next.curvature = track.curvature;
  const consistMaxSpeed = loco.isFixedConsist
    ? loco.maxSpeedKmh
    : Math.min(loco.maxSpeedKmh, coach.maxSpeedKmh);
  next.lineSpeedLimitKmh = Math.min(track.speedLimitKmh, consistMaxSpeed);

  // Locate next upcoming signal & evaluate its 4-aspect state
  let upcomingSignal = corridor.signals[corridor.signals.length - 1];
  for (const sig of corridor.signals) {
    if (sig.distanceM > next.distanceM - 5) {
      upcomingSignal = sig;
      break;
    }
  }
  const nextSigDist = Math.max(0, upcomingSignal.distanceM - next.distanceM);
  const nextSigAspect = evaluateSignalAspect(upcomingSignal, next.elapsedSec, next.distanceM);
  next.nextSignalAspect = nextSigAspect;
  next.nextSignalDistM = nextSigDist;
  next.nextSignalLabel = upcomingSignal.label;

  // Check if approaching a Whistle Board (W/L)
  next.approachingWhistleBoard = corridor.whistleBoards.some(
    (wb) => wb.distanceM - next.distanceM > -30 && wb.distanceM - next.distanceM < 320
  );

  // Kavach Automatic Train Protection (ATP) braking curve & speed supervision
  const aspectLimit = signalAspectSpeedLimitKmh(nextSigAspect, next.lineSpeedLimitKmh);
  let ceilingKmh = next.lineSpeedLimitKmh;
  if (nextSigAspect === 'RED') {
    // Safe braking deceleration curve: v = sqrt(2 * a * d), a = 0.52 m/s^2 with 40m safety overlap
    const safeDist = Math.max(0, nextSigDist - 40);
    const safeSpeedKmh = Math.sqrt(2 * 0.52 * safeDist) * 3.6;
    ceilingKmh = Math.min(ceilingKmh, safeSpeedKmh);
  } else if (nextSigAspect === 'YELLOW' || nextSigAspect === 'DOUBLE_YELLOW') {
    const targetMs = aspectLimit / 3.6;
    const safeDist = Math.max(0, nextSigDist - 25);
    const curveKmh = Math.sqrt(targetMs * targetMs + 2 * 0.48 * safeDist) * 3.6;
    ceilingKmh = Math.min(ceilingKmh, Math.max(aspectLimit, curveKmh));
  }

  next.kavachCeilingKmh = Math.round(ceilingKmh);
  next.kavachTargetSpeedKmh = Math.round(aspectLimit);

  let kavachAutoBrake = 0;
  const currentKmh = Math.abs(next.speedMs) * 3.6;

  // SPAD check (crossing a RED signal)
  if (nextSigAspect === 'RED' && nextSigDist < 12 && currentKmh > 2) {
    next.kavachState = 'SPAD_TRIP';
    next.kavachMessage = 'KAVACH SPAD EMERGENCY BRAKE';
    kavachAutoBrake = 1.2;
    if (prev.kavachState !== 'SPAD_TRIP') {
      next.spadCount += 1;
    }
  } else if (currentKmh > ceilingKmh + 8) {
    next.kavachState = 'BRAKE_INTERVENTION';
    next.kavachMessage = `KAVACH AUTO-BRAKE · LIMIT ${Math.round(ceilingKmh)} KM/H`;
    kavachAutoBrake = 0.95;
    next.overspeedSeconds += dt;
  } else if (currentKmh > ceilingKmh + 2) {
    next.kavachState = 'OVERSPEED';
    next.kavachMessage = `OVERSPEED WARNING · REDUCE TO ${Math.round(ceilingKmh)} KM/H`;
    next.overspeedSeconds += dt;
  } else if (nextSigAspect === 'RED' && nextSigDist < 700) {
    next.kavachState = 'APPROACH_WARN';
    next.kavachMessage = `DANGER AHEAD · STOP IN ${Math.round(nextSigDist)}M`;
  } else if (nextSigAspect === 'YELLOW' && nextSigDist < 850) {
    next.kavachState = 'APPROACH_WARN';
    next.kavachMessage = 'CAUTION ASPECT · TARGET 45 KM/H';
  } else {
    next.kavachState = 'NORMAL';
    next.kavachMessage = `KAVACH FS · CEILING ${Math.round(ceilingKmh)} KM/H`;
  }

  // Twin-Pipe Air Brake Pneumatic Simulation (BP = 5.0 kg/cm^2, FP = 6.0 kg/cm^2)
  const effectiveA9 = Math.max(next.trainBrakeA9, kavachAutoBrake);
  const targetBpFront =
    effectiveA9 >= 1.1 ? 0.0 : Math.max(3.2, 5.0 - effectiveA9 * 1.8);

  // Front BP vents quickly on application and twin-pipe FP (6.0 kg/cm^2) speeds up recharge on release
  const bpFrontRate = targetBpFront < next.brakePipeFrontKgCm2 ? 1.15 : 1.05;
  next.brakePipeFrontKgCm2 += (targetBpFront - next.brakePipeFrontKgCm2) * Math.min(1, dt * bpFrontRate * 2.4);

  // Pneumatic pressure wave propagation along rake length (longer freight trains propagate slower!)
  const propagationSpeedMs = effectiveA9 >= 1.1 ? 280 : 175;
  const rakePropagationTimeSec = Math.max(0.35, massInfo.totalLengthMeters / propagationSpeedMs);
  const rearAlpha = Math.min(1, dt / rakePropagationTimeSec);
  next.brakePipeRearKgCm2 += (next.brakePipeFrontKgCm2 - next.brakePipeRearKgCm2) * rearAlpha;

  // Feed pipe dips slightly during heavy release recharging, then stabilizes at 6.0 kg/cm^2
  const recharging = targetBpFront > next.brakePipeFrontKgCm2 + 0.08;
  const targetFp = recharging ? 5.65 : 6.0;
  next.feedPipeKgCm2 += (targetFp - next.feedPipeKgCm2) * Math.min(1, dt * 1.4);

  // Average BP reduction drives brake cylinder pressure across the rake (0..3.8 kg/cm^2)
  const avgBp = (next.brakePipeFrontKgCm2 + next.brakePipeRearKgCm2) * 0.5;
  const bpDrop = Math.max(0, 5.0 - avgBp);
  const trainBrakeCyl = bpDrop < 0.05 ? 0 : Math.min(3.8, bpDrop * 2.15);
  const locoBrakeCyl = next.locoBrakeSA9 * 3.5;
  next.brakeCylinderKgCm2 = Math.max(trainBrakeCyl, locoBrakeCyl);

  // Traction eligibility
  const powerAvailable =
    next.reverser !== 0 &&
    kavachAutoBrake < 0.8 &&
    (!isElectric || (next.pantographHeight > 0.88 && next.vcbClosed && !inNeutral));

  const rawTeKn = powerAvailable
    ? computeLocomotiveMaxTractiveEffortKn(loco, next.speedMs, next.throttleFraction, config.pushPullRearLoco)
    : 0;

  // Adhesion & Wheel Slip physics
  const adhesion = getWeatherAdhesionCoefficient(weather, next.sanderActive);
  const adhesiveMassTonnes = loco.isFixedConsist
    ? massInfo.totalMassTonnes * 0.5
    : massInfo.locoMassTonnes;
  const adhesionLimitKn = adhesiveMassTonnes * 9.81 * adhesion;

  if (rawTeKn > adhesionLimitKn && Math.abs(next.speedMs) < 28) {
    next.wheelSlip = true;
    // Wheel slip reduces effective traction to sliding friction (~62% of adhesion limit)
    next.tractiveEffortKn = adhesionLimitKn * 0.62;
  } else {
    next.wheelSlip = false;
    next.tractiveEffortKn = rawTeKn;
  }

  // Braking forces: Pneumatic train brakes + Independent SA9 loco brake + Dynamic/Regenerative brake
  const trainBrakeMaxKn = massInfo.totalMassTonnes * 0.92; // ~0.92 kN per tonne at full 3.8 kg/cm^2
  const pneumaticTrainBrakeKn = (trainBrakeCyl / 3.8) * trainBrakeMaxKn;
  const independentLocoBrakeKn = (locoBrakeCyl / 3.5) * massInfo.locoMassTonnes * 1.35;

  // Dynamic / regenerative braking works when moving > 4 m/s and throttle is 0
  const autoDynBlend = next.throttleNotch === 0 && effectiveA9 > 0.08 ? Math.min(1, effectiveA9 * 1.1) : 0;
  const effectiveDyn = Math.max(next.dynamicBrake, autoDynBlend);
  const dynSpeedFactor = Math.min(1, Math.max(0, (Math.abs(next.speedMs) - 2.5) / 8));
  const dynamicBrakeKn =
    effectiveDyn *
    loco.dynamicBrakeKn *
    dynSpeedFactor *
    (loco.isPushPullCapable && config.pushPullRearLoco ? 1.8 : 1);

  const totalBrakingKn = pneumaticTrainBrakeKn + independentLocoBrakeKn + dynamicBrakeKn;
  next.brakingForceKn = totalBrakingKn;

  // Resistive forces (Davis rolling + aerodynamic + curve + gravity grade)
  const vAbs = Math.abs(next.speedMs);
  const rollingResistKn = massInfo.totalMassTonnes * (0.012 + 0.00038 * vAbs);
  const aeroFactor = loco.bodyStyle === 'vandebharat' || loco.bodyStyle === 'wap5' ? 0.0055 : 0.0085;
  const aeroResistKn = aeroFactor * vAbs * vAbs * (1 + massInfo.totalVehicles * 0.035);
  const curveRadiusM = Math.abs(track.curvature) > 1e-6 ? 1 / Math.abs(track.curvature) : 999999;
  const curveResistKn =
    curveRadiusM < 5000 ? massInfo.totalMassTonnes * (0.65 / Math.max(120, curveRadiusM)) * 9.81 : 0;
  // Positive grade pulls train backward (-X along track), negative grade pushes forward
  const gradeForceKn = -massInfo.totalMassTonnes * 9.81 * Math.sin(Math.atan(track.grade));

  // Net force along track direction
  const signedTractionKn = next.reverser * next.tractiveEffortKn;
  const motionDir =
    Math.abs(next.speedMs) > 0.02
      ? Math.sign(next.speedMs)
      : Math.sign(signedTractionKn + gradeForceKn);

  let netForceKn = signedTractionKn + gradeForceKn;
  const passiveAndBrakeKn = rollingResistKn + aeroResistKn + curveResistKn + totalBrakingKn;

  if (Math.abs(next.speedMs) < 0.03 && Math.abs(netForceKn) <= passiveAndBrakeKn) {
    // Static holding friction prevents creep on platforms/grades when braked
    next.speedMs = 0;
    next.accelerationMs2 = 0;
  } else {
    netForceKn -= motionDir * passiveAndBrakeKn;
    // Effective rotating inertia adds ~6% mass
    const effectiveMassTonnes = massInfo.totalMassTonnes * 1.06;
    const accel = netForceKn / effectiveMassTonnes; // kN / tonnes = m/s^2
    let newSpeed = next.speedMs + accel * dt;

    // Prevent brakes from reversing the train through zero
    if (next.speedMs !== 0 && Math.sign(newSpeed) !== Math.sign(next.speedMs) && totalBrakingKn > Math.abs(signedTractionKn)) {
      newSpeed = 0;
    }

    // Clamp max reverse speed to -45 km/h
    const minSpeedMs = -45 / 3.6;
    const maxSpeedMs = (loco.maxSpeedKmh + 12) / 3.6;
    next.speedMs = Math.max(minSpeedMs, Math.min(maxSpeedMs, newSpeed));
    next.accelerationMs2 = accel;
  }

  next.distanceM = Math.max(-150, next.distanceM + next.speedMs * dt);
  next.speedKmh = Math.abs(next.speedMs) * 3.6;
  if (next.speedKmh > next.maxSpeedReachedKmh) {
    next.maxSpeedReachedKmh = next.speedKmh;
  }

  // Next station distance, count, ETA, and destination arrival
  let passedCount = 0;
  let nextStop = corridor.stops[corridor.stops.length - 1];
  for (let i = 1; i < corridor.stops.length; i++) {
    const st = corridor.stops[i];
    if (next.distanceM > st.distanceM + 220) {
      passedCount++;
    } else {
      nextStop = st;
      break;
    }
  }
  next.stationsPassed = passedCount;
  next.nextStationName = nextStop.station.name;
  next.nextStationCode = nextStop.station.code;
  next.nextStationDistM = Math.max(0, nextStop.distanceM - next.distanceM);
  next.etaSeconds = next.speedMs > 1.5 ? Math.round(next.nextStationDistM / next.speedMs) : 0;

  // Destination reached when arriving at destination platform & slowing down (or passing it)
  if (
    next.distanceM >= corridor.simLengthM - 160 &&
    (next.speedKmh < 8 || next.distanceM >= corridor.simLengthM + 120)
  ) {
    next.reachedDestination = true;
  }

  return next;
}
