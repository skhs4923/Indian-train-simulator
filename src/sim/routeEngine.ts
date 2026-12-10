import { STATIONS, StationInfo, getStationByCode } from '../data/stations';

export type SignalAspect = 'RED' | 'YELLOW' | 'DOUBLE_YELLOW' | 'GREEN';

export type TrackFeature = 'open' | 'station' | 'bridge' | 'tunnel' | 'ghat' | 'level_crossing';

export interface RouteStationStop {
  station: StationInfo;
  distanceM: number; // distance along track spline in meters
  platformLengthM: number;
  isProceduralHalt: boolean;
  hasLoopTrain: boolean;
}

export interface SignalBlock {
  id: string;
  distanceM: number;
  baseAspect: SignalAspect;
  speedLimitKmh: number;
  label: string;
  isStationStarter: boolean;
}

export interface NeutralSection {
  id: string;
  startM: number;
  endM: number;
  label: string;
}

export interface WhistleBoard {
  distanceM: number;
  reason: 'Level Crossing' | 'Tunnel Portal' | 'Bridge Approach';
}

export interface TrackSegment {
  startM: number;
  endM: number;
  startX: number;
  startY: number;
  startZ: number;
  startHeading: number;
  curvature: number; // rad per meter (0 = straight, +/- = curve)
  grade: number; // rise/run (e.g., 0.027 = 1 in 37 climb)
  cantRad: number; // superelevation roll angle
  speedLimitKmh: number;
  feature: TrackFeature;
}

export interface TrackSample {
  x: number;
  y: number;
  z: number;
  heading: number; // yaw around Y in radians (0 = -Z forward)
  pitch: number; // upward slope angle in radians
  cant: number; // roll angle in radians
  curvature: number;
  grade: number; // rise/run
  gradientLabel: string; // e.g. "1 in 37 ▲", "LEVEL", "1 in 120 ▼"
  speedLimitKmh: number;
  feature: TrackFeature;
}

export interface RouteCorridor {
  id: string;
  origin: StationInfo;
  destination: StationInfo;
  realDistanceKm: number;
  simLengthM: number;
  stops: RouteStationStop[];
  segments: TrackSegment[];
  signals: SignalBlock[];
  neutralSections: NeutralSection[];
  whistleBoards: WhistleBoard[];
  maxLineSpeedKmh: number;
  isGhatRoute: boolean;
}

// Deterministic Mulberry32 PRNG for reproducible corridors & procedural halts
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const HALT_PREFIXES: Record<string, Array<[string, string, string]>> = {
  Maharashtra: [
    ['Shiv', 'शिव', 'शिव'],
    ['Deccan', 'डेक्कन', 'डेक्कन'],
    ['Sahyadri', 'सह्याद्री', 'सह्याद्री'],
    ['Wada', 'वाडा', 'वाडा'],
    ['Khand', 'खंड', 'खंड'],
  ],
  Karnataka: [
    ['Nandi', 'नंदी', 'ನಂದಿ'],
    ['Kaveri', 'कावेरी', 'ಕಾವೇರಿ'],
    ['Malnad', 'मलनाड', 'ಮಲೆನಾಡು'],
    ['Devan', 'देवन', 'ದೇವನ'],
    ['Halli', 'हल्ली', 'ಹಳ್ಳಿ'],
  ],
  'Tamil Nadu': [
    ['Chola', 'चोल', 'சோழ'],
    ['Kaveri', 'कावेरी', 'காவேரி'],
    ['Pallava', 'पल्लव', 'பல்லவ'],
    ['Vellore', 'वेल्लोर', 'வேலூர்'],
    ['Marudam', 'मरुदम', 'மருதம்'],
  ],
  Kerala: [
    ['Malabar', 'मालाबार', 'മലബാർ'],
    ['Periyar', 'पेरियार', 'പെരിയാർ'],
    ['Nilambur', 'नीलांबुर', 'നിലമ്പൂർ'],
    ['Kayal', 'कायल', 'കായൽ'],
  ],
  Gujarat: [
    ['Saurashtra', 'सौराष्ट्र', 'સૌરાષ્ટ્ર'],
    ['Narmada', 'नर्मदा', 'નર્મદા'],
    ['Sabarmati', 'साबरमती', 'સાબરમતી'],
    ['Gir', 'गिर', 'ગીર'],
  ],
  'West Bengal': [
    ['Hooghly', 'हुगली', 'হুগলি'],
    ['Sonar', 'सोनार', 'সোনার'],
    ['Banga', 'बंग', 'বঙ্গ'],
    ['Damodar', 'दामोदर', 'দামোদর'],
  ],
  default: [
    ['Pratap', 'प्रताप', 'प्रताप'],
    ['Surya', 'सूर्य', 'सूर्य'],
    ['Ganga', 'गंगा', 'गंगा'],
    ['Vindhya', 'विंध्य', 'विंध्य'],
    ['Chandra', 'चंद्र', 'चंद्र'],
    ['Kisan', 'किसान', 'किसान'],
  ],
};

const HALT_SUFFIXES: Array<[string, string]> = [
  ['Road', 'रोड'],
  ['Nagar', 'नगर'],
  ['Halt', 'हॉल्ट'],
  ['Puram', 'पुरम'],
  ['Ganj', 'गंज'],
];

function createProceduralHalt(
  origin: StationInfo,
  dest: StationInfo,
  frac: number,
  index: number,
  rng: () => number
): StationInfo {
  const ref = frac < 0.5 ? origin : dest;
  const pool = HALT_PREFIXES[ref.state] ?? HALT_PREFIXES.default;
  const [preEn, preHi, preReg] = pool[(index + Math.floor(rng() * pool.length)) % pool.length];
  const [sufEn, sufHi] = HALT_SUFFIXES[(index * 3 + Math.floor(rng() * HALT_SUFFIXES.length)) % HALT_SUFFIXES.length];
  const code = `${preEn.slice(0, 2).toUpperCase()}${sufEn.slice(0, 1).toUpperCase()}${index + 1}`;
  const lat = origin.lat + (dest.lat - origin.lat) * frac;
  const lng = origin.lng + (dest.lng - origin.lng) * frac;
  const elevationM = Math.round(origin.elevationM + (dest.elevationM - origin.elevationM) * frac);
  return {
    code,
    name: `${preEn} ${sufEn}`,
    hindiName: `${preHi} ${sufHi}`,
    regionalName: `${preReg} ${sufHi}`,
    regionalLang: ref.regionalLang,
    state: ref.state,
    zone: ref.zone,
    lat,
    lng,
    elevationM,
    platforms: 2,
    terrain: ref.terrain,
  };
}

export function formatGradientLabel(grade: number): string {
  const abs = Math.abs(grade);
  if (abs < 0.0012) return 'LEVEL';
  const ratio = Math.min(999, Math.max(25, Math.round(1 / abs)));
  return grade > 0 ? `1 in ${ratio} ▲` : `1 in ${ratio} ▼`;
}

export function buildRouteCorridor(originCode: string, destCode: string): RouteCorridor {
  const origin = getStationByCode(originCode);
  let destination = getStationByCode(destCode);
  if (origin.code === destination.code) {
    destination = STATIONS.find((s) => s.code !== origin.code) ?? STATIONS[1];
  }

  const seed = hashString(`${origin.code}->${destination.code}`);
  const rng = mulberry32(seed);
  const directKm = Math.max(18, Math.round(haversineKm(origin.lat, origin.lng, destination.lat, destination.lng) * 1.18));

  // Find real intermediate stations lying close to the Origin -> Destination corridor
  const dx = destination.lng - origin.lng;
  const dy = destination.lat - origin.lat;
  const lenSq = Math.max(0.0001, dx * dx + dy * dy);
  const intermediates: Array<{ station: StationInfo; t: number }> = [];

  for (const st of STATIONS) {
    if (st.code === origin.code || st.code === destination.code) continue;
    const t = ((st.lng - origin.lng) * dx + (st.lat - origin.lat) * dy) / lenSq;
    if (t <= 0.08 || t >= 0.92) continue;
    const projLng = origin.lng + dx * t;
    const projLat = origin.lat + dy * t;
    const perpKm = haversineKm(st.lat, st.lng, projLat, projLng);
    if (perpKm < Math.max(28, directKm * 0.09)) {
      intermediates.push({ station: st, t });
    }
  }

  intermediates.sort((a, b) => a.t - b.t);

  // Build ordered station chain with realistic spacing & deterministic procedural halts
  // For ultra-long routes (500+ km), keep real distance accurately mapped in meters so floating origin works seamlessly!
  const simLengthM = Math.max(14000, directKm * 1000);
  const stops: RouteStationStop[] = [
    {
      station: origin,
      distanceM: 0,
      platformLengthM: 420,
      isProceduralHalt: false,
      hasLoopTrain: true,
    },
  ];

  // Select well-spaced real intermediate stations (at least 6 km apart)
  let lastDistM = 0;
  for (const item of intermediates) {
    const dM = Math.round((item.t * simLengthM) / 100) * 100;
    if (dM - lastDistM >= 5500 && simLengthM - dM >= 5500) {
      stops.push({
        station: item.station,
        distanceM: dM,
        platformLengthM: item.station.platforms >= 5 ? 400 : 320,
        isProceduralHalt: false,
        hasLoopTrain: rng() > 0.35,
      });
      lastDistM = dM;
    }
  }

  // Insert deterministic procedural regional halts in any gap > 9km so drivers always see upcoming stations
  const filledStops: RouteStationStop[] = [];
  const allMajor = [
    ...stops,
    {
      station: destination,
      distanceM: simLengthM,
      platformLengthM: 440,
      isProceduralHalt: false,
      hasLoopTrain: true,
    },
  ];

  let haltCounter = 0;
  for (let i = 0; i < allMajor.length - 1; i++) {
    const a = allMajor[i];
    const b = allMajor[i + 1];
    filledStops.push(a);
    const gapM = b.distanceM - a.distanceM;
    if (gapM > 8500) {
      const numHalts = Math.min(4, Math.floor(gapM / 7500));
      for (let h = 1; h <= numHalts; h++) {
        const distM = Math.round((a.distanceM + (gapM * h) / (numHalts + 1)) / 100) * 100;
        const frac = distM / simLengthM;
        filledStops.push({
          station: createProceduralHalt(origin, destination, frac, haltCounter++, rng),
          distanceM: distM,
          platformLengthM: 260,
          isProceduralHalt: true,
          hasLoopTrain: rng() > 0.65,
        });
      }
    }
  }
  filledStops.push(allMajor[allMajor.length - 1]);

  // Detect steep Ghat routes (Bhor Ghat CSMT-PUNE/LNL, Braganza Ghat UBL-VSG/QLM, Sakleshpur, Thull Ghat, Konkan)
  const isGhatRoute =
    filledStops.some((s) => s.station.terrain === 'ghat') ||
    Math.abs(destination.elevationM - origin.elevationM) > 350;

  const maxLineSpeedKmh = isGhatRoute ? 110 : 160;

  // Generate piecewise-smooth analytical TrackSegments along the entire corridor
  // Start with a 700m straight level platform exit at origin so spawn vista is clean & unobstructed!
  const segments: TrackSegment[] = [];
  let curS = -600; // allow rear of long 58-wagon consist behind s = 0
  let curX = 0;
  let curY = origin.elevationM;
  let curZ = 600; // moving toward -Z initially
  let curHeading = 0; // heading 0 => forward along -Z

  const pushSegment = (
    lengthM: number,
    curvature: number,
    grade: number,
    feature: TrackFeature,
    speedLimitKmh: number
  ) => {
    const startS = curS;
    const endS = curS + lengthM;
    // Superelevation cant proportional to curvature (capped at 5.5 deg)
    const cantRad = Math.max(-0.095, Math.min(0.095, curvature * 42));
    segments.push({
      startM: startS,
      endM: endS,
      startX: curX,
      startY: curY,
      startZ: curZ,
      startHeading: curHeading,
      curvature,
      grade,
      cantRad,
      speedLimitKmh,
      feature,
    });

    // Advance endpoint analytically
    if (Math.abs(curvature) < 1e-6) {
      curX += -Math.sin(curHeading) * lengthM;
      curZ += -Math.cos(curHeading) * lengthM;
    } else {
      const endHeading = curHeading + curvature * lengthM;
      const radius = 1 / curvature;
      curX += radius * (Math.cos(endHeading) - Math.cos(curHeading));
      curZ += -radius * (Math.sin(endHeading) - Math.sin(curHeading));
      curHeading = endHeading;
    }
    curY += grade * lengthM;
    curS = endS;
  };

  // Pre-origin approach & Origin Station straight level yard (-600m to +700m)
  pushSegment(1300, 0, 0, 'station', 80);

  let segIdx = 0;
  while (curS < simLengthM + 800) {
    // Check if near any upcoming station stop
    const nearStop = filledStops.find(
      (st) => st.distanceM > 500 && curS + 450 >= st.distanceM - 250 && curS <= st.distanceM + 350
    );
    if (nearStop) {
      const remainToEndOfStation = Math.max(350, nearStop.distanceM + 350 - curS);
      pushSegment(remainToEndOfStation, 0, 0, 'station', Math.min(90, maxLineSpeedKmh));
      continue;
    }

    const segLen = 450 + Math.round(rng() * 550);
    const nextDist = Math.min(segLen, simLengthM + 800 - curS);
    const progress = Math.max(0, Math.min(1, curS / simLengthM));

    // Compute desired grade toward destination elevation + dramatic ghat/terrain undulations
    const targetElev = origin.elevationM + (destination.elevationM - origin.elevationM) * progress;
    const elevDiff = targetElev - curY;
    let grade = Math.max(-0.025, Math.min(0.027, elevDiff / 900));

    let curvature = 0;
    let feature: TrackFeature = 'open';
    let speedLimit = maxLineSpeedKmh;

    const roll = rng();
    if (isGhatRoute && segIdx % 3 === 1) {
      feature = roll < 0.35 ? 'tunnel' : 'ghat';
      // Realistic Bhor Ghat / Braganza Ghat steep gradients up to 1 in 37 (0.027)
      grade = (destination.elevationM >= origin.elevationM ? 1 : -1) * (0.015 + rng() * 0.012);
      curvature = (rng() > 0.5 ? 1 : -1) * (0.00055 + rng() * 0.00075);
      speedLimit = 65;
    } else if (roll < 0.14) {
      feature = 'bridge';
      grade = 0;
      curvature = 0;
      speedLimit = Math.min(110, maxLineSpeedKmh);
    } else if (roll < 0.24 && (isGhatRoute || origin.terrain === 'hills' || destination.terrain === 'hills')) {
      feature = 'tunnel';
      grade = (rng() - 0.5) * 0.008;
      curvature = (rng() - 0.5) * 0.0004;
      speedLimit = 90;
    } else if (roll < 0.38) {
      feature = 'level_crossing';
      grade = 0;
      curvature = 0;
      speedLimit = Math.min(130, maxLineSpeedKmh);
    } else if (roll < 0.72) {
      // Sweeping main-line curve
      const sign = rng() > 0.5 ? 1 : -1;
      curvature = sign * (0.00022 + rng() * 0.00048);
      grade += (rng() - 0.5) * 0.008;
      speedLimit = Math.abs(curvature) > 0.00055 ? 105 : Math.min(140, maxLineSpeedKmh);
    } else {
      // Straight high-speed tangent track
      curvature = 0;
      grade += (rng() - 0.5) * 0.004;
      speedLimit = maxLineSpeedKmh;
    }

    pushSegment(nextDist, curvature, grade, feature, speedLimit);
    segIdx++;
  }

  // Generate 4-aspect Indian Railways Signal Blocks every ~1,200m
  const signals: SignalBlock[] = [];
  // Starter signal right ahead of Origin platform (+240m) — starts GREEN so player can depart cleanly!
  signals.push({
    id: 'SIG-START',
    distanceM: 240,
    baseAspect: 'GREEN',
    speedLimitKmh: maxLineSpeedKmh,
    label: `${origin.code} STARTER`,
    isStationStarter: true,
  });

  for (let s = 1400; s < simLengthM; s += 1250) {
    const idx = Math.floor(s / 1250);
    // Pattern creates realistic Green -> Double Yellow -> Yellow -> Red block progression ahead
    const mod = idx % 7;
    let baseAspect: SignalAspect = 'GREEN';
    if (mod === 4) baseAspect = 'DOUBLE_YELLOW';
    else if (mod === 5) baseAspect = 'YELLOW';
    else if (mod === 6) baseAspect = 'RED';
    const nearSt = filledStops.find((st) => Math.abs(st.distanceM - s) < 500);
    signals.push({
      id: `SIG-${idx}`,
      distanceM: s,
      baseAspect,
      speedLimitKmh: baseAspect === 'GREEN' ? maxLineSpeedKmh : baseAspect === 'DOUBLE_YELLOW' ? 75 : baseAspect === 'YELLOW' ? 45 : 0,
      label: nearSt ? `${nearSt.station.code} HOME` : `AUTO ${idx}`,
      isStationStarter: !!nearSt,
    });
  }

  // Generate OHE Neutral Sections (first one at 3.4 km so players can experience VCB coasting early, then every ~15 km)
  const neutralSections: NeutralSection[] = [];
  for (let s = 3400; s < simLengthM - 1500; s += 14500) {
    neutralSections.push({
      id: `NS-${neutralSections.length + 1}`,
      startM: s,
      endM: s + 42, // authentic ~41m PTFE short neutral section
      label: `OHE NEUTRAL SECTION ${neutralSections.length + 1}`,
    });
  }

  // Generate Whistle Boards (W/L) 350m before level crossings, tunnels, and bridges
  const whistleBoards: WhistleBoard[] = [];
  for (const seg of segments) {
    if (seg.startM > 500 && (seg.feature === 'level_crossing' || seg.feature === 'tunnel' || seg.feature === 'bridge')) {
      whistleBoards.push({
        distanceM: Math.max(400, seg.startM - 280),
        reason:
          seg.feature === 'level_crossing'
            ? 'Level Crossing'
            : seg.feature === 'tunnel'
              ? 'Tunnel Portal'
              : 'Bridge Approach',
      });
    }
  }

  return {
    id: `${origin.code}_${destination.code}`,
    origin,
    destination,
    realDistanceKm: directKm,
    simLengthM,
    stops: filledStops,
    segments,
    signals,
    neutralSections,
    whistleBoards,
    maxLineSpeedKmh,
    isGhatRoute,
  };
}

// Binary search for O(log N) track spline sampling across 500+ km corridors
export function sampleTrack(corridor: RouteCorridor, s: number): TrackSample {
  const segs = corridor.segments;
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].endM < s) lo = mid + 1;
    else hi = mid;
  }
  const seg = segs[lo] ?? segs[segs.length - 1];
  const localS = Math.max(0, Math.min(seg.endM - seg.startM, s - seg.startM));

  let x = seg.startX;
  let z = seg.startZ;
  let heading = seg.startHeading;

  if (Math.abs(seg.curvature) < 1e-6) {
    x += -Math.sin(heading) * localS;
    z += -Math.cos(heading) * localS;
  } else {
    heading = seg.startHeading + seg.curvature * localS;
    const radius = 1 / seg.curvature;
    x += radius * (Math.cos(heading) - Math.cos(seg.startHeading));
    z += -radius * (Math.sin(heading) - Math.sin(seg.startHeading));
  }

  const y = seg.startY + seg.grade * localS;
  const pitch = Math.atan(seg.grade);

  return {
    x,
    y,
    z,
    heading,
    pitch,
    cant: seg.cantRad,
    curvature: seg.curvature,
    grade: seg.grade,
    gradientLabel: formatGradientLabel(seg.grade),
    speedLimitKmh: seg.speedLimitKmh,
    feature: seg.feature,
  };
}

// Evaluate live dynamic aspect of a signal block (simulates AI train ahead clearing blocks over time)
export function evaluateSignalAspect(signal: SignalBlock, simTimeSec: number, trainDistanceM: number): SignalAspect {
  if (signal.isStationStarter && signal.distanceM < 500) {
    return 'GREEN';
  }
  if (signal.baseAspect === 'GREEN') return 'GREEN';

  // AI block ahead clears every ~45 seconds so a Red signal dynamically steps Red -> Yellow -> Double Yellow -> Green
  const cycle = Math.floor((simTimeSec + signal.distanceM * 0.01) / 38) % 4;
  // If train stopped very close to a RED signal (< 180m), grant clearance after brief wait so player is never soft-locked
  if (signal.baseAspect === 'RED') {
    const dist = signal.distanceM - trainDistanceM;
    if (dist > 0 && dist < 180 && cycle >= 1) return 'YELLOW';
    if (cycle === 0) return 'RED';
    if (cycle === 1) return 'YELLOW';
    if (cycle === 2) return 'DOUBLE_YELLOW';
    return 'GREEN';
  }
  if (signal.baseAspect === 'YELLOW') {
    return cycle >= 2 ? 'DOUBLE_YELLOW' : 'YELLOW';
  }
  return cycle >= 3 ? 'GREEN' : 'DOUBLE_YELLOW';
}

export function signalAspectSpeedLimitKmh(aspect: SignalAspect, lineSpeedKmh: number): number {
  switch (aspect) {
    case 'RED':
      return 0;
    case 'YELLOW':
      return 45;
    case 'DOUBLE_YELLOW':
      return 75;
    case 'GREEN':
      return lineSpeedKmh;
  }
}

export interface FloatingOriginState {
  originX: number;
  originY: number;
  originZ: number;
  shiftCount: number;
}

// Smoothly shift floating origin every 2,000m so 500+ km routes have zero WebGL float32 precision jitter
export function updateFloatingOrigin(
  worldX: number,
  worldY: number,
  worldZ: number,
  current: FloatingOriginState,
  thresholdM = 2000
): FloatingOriginState {
  const dx = worldX - current.originX;
  const dz = worldZ - current.originZ;
  if (dx * dx + dz * dz > thresholdM * thresholdM) {
    return {
      originX: worldX,
      originY: worldY,
      originZ: worldZ,
      shiftCount: current.shiftCount + 1,
    };
  }
  return current;
}
