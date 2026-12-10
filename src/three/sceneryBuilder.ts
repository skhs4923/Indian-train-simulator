import * as THREE from 'three';
import {
  RouteCorridor,
  RouteStationStop,
  SignalAspect,
  sampleTrack,
} from '../sim/routeEngine';
import {
  getCoachPositionLedTexture,
  getPlatformTexture,
  getSignboardTexture,
  getStationNameboardTexture,
} from './textures';

export interface SignalMeshHandle {
  signalId: string;
  distanceM: number;
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  yellowTopMat: THREE.MeshStandardMaterial;
  yellowBotMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

const concreteMat = new THREE.MeshStandardMaterial({
  color: '#8B9095',
  roughness: 0.85,
  metalness: 0.08,
});

const galvanizedSteelMat = new THREE.MeshStandardMaterial({
  color: '#64748B',
  roughness: 0.38,
  metalness: 0.78,
});

const roofSheetMat = new THREE.MeshStandardMaterial({
  color: '#334155',
  roughness: 0.55,
  metalness: 0.45,
});

const railSteelMat = new THREE.MeshStandardMaterial({
  color: '#94A3B8',
  roughness: 0.24,
  metalness: 0.92,
});

const sleeperConcreteMat = new THREE.MeshStandardMaterial({
  color: '#78756E',
  roughness: 0.9,
  metalness: 0.05,
});

const catenaryWireMat = new THREE.MeshBasicMaterial({
  color: '#1E293B',
});

// Build a complete 3D procedural Indian Railways Multi-Platform Station
export function buildStationGroup(
  stop: RouteStationStop,
  corridor: RouteCorridor,
  originX: number,
  originY: number,
  originZ: number,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();
  const sample = sampleTrack(corridor, stop.distanceM);

  group.position.set(sample.x - originX, sample.y - originY, sample.z - originZ);
  group.rotation.y = sample.heading;

  const platLen = stop.platformLengthM;
  const platTex = getPlatformTexture(isSoftwareGl ? 1 : 4);
  const platTopMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: platTex,
    roughness: 0.78,
    metalness: 0.08,
  });

  // Main Platform 1 (Right side, x = +4.8m) & Platform 2 (Left side, x = -4.8m)
  for (const side of [1, -1]) {
    const px = side * 4.85;
    const platDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.15, platLen),
      [concreteMat, concreteMat, platTopMat, concreteMat, concreteMat, concreteMat]
    );
    platDeck.position.set(px, 0.58, 0);
    group.add(platDeck);

    // Corrugated steel platform shelter canopy covering central 55% of platform
    const shelterLen = platLen * 0.52;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, shelterLen), roofSheetMat);
    canopy.position.set(px, 5.15, 0);
    group.add(canopy);

    // Shelter steel support pillars
    const pillarGeo = new THREE.CylinderGeometry(0.12, 0.14, 4.05, 8);
    for (let z = -shelterLen / 2 + 12; z <= shelterLen / 2 - 12; z += 18) {
      const p = new THREE.Mesh(pillarGeo, galvanizedSteelMat);
      p.position.set(px + side * 0.35, 3.1, z);
      group.add(p);
    }

    // Authentic Yellow Indian Railways Station Nameboards (near train nose + both ends of platform!)
    const boardTex = getStationNameboardTexture(stop.station, isSoftwareGl ? 1 : 4);
    const boardMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: boardTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    const boardZPositions = [-platLen * 0.38, -14, platLen * 0.38];
    for (const bz of boardZPositions) {
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 5.6), [
        boardMat,
        boardMat,
        concreteMat,
        concreteMat,
        concreteMat,
        concreteMat,
      ]);
      boardFrame.position.set(px + side * 1.45, 2.75, bz);
      group.add(boardFrame);

      // Nameboard twin concrete support legs
      for (const lz of [-2.1, 2.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.5, 0.26), concreteMat);
        leg.position.set(px + side * 1.45, 1.5, bz + lz);
        group.add(leg);
      }
    }

    // Digital Coach Position LED Indicator Boards hanging along platform edge
    const coachTags = ['ENG', 'EOG', 'B1', 'B2', 'A1', 'S1'];
    for (let ci = 0; ci < coachTags.length; ci++) {
      const cz = -shelterLen * 0.42 + ci * (shelterLen * 0.165);
      const ledTex = getCoachPositionLedTexture(coachTags[ci], '12951');
      const ledBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.44, 0.16),
        new THREE.MeshBasicMaterial({ map: ledTex })
      );
      ledBox.position.set(px - side * 1.9, 4.45, cz);
      group.add(ledBox);
    }

    // Iconic Blue Indian Railways Water Booth (Pani / Drinking Water Kiosk)
    const waterBooth = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.8, 3.6),
      new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.5, metalness: 0.2 })
    );
    waterBooth.position.set(px + side * 1.8, 2.05, 22);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 4.0), roofSheetMat);
    boothRoof.position.set(px + side * 1.8, 3.02, 22);
    group.add(waterBooth, boothRoof);

    // Concrete platform benches
    for (let bz = -60; bz <= 60; bz += 30) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 2.4), concreteMat);
      bench.position.set(px + side * 1.2, 1.42, bz);
      group.add(bench);
    }
  }

  // Elevated Steel Foot Overbridge (FOB) spanning across tracks & platforms (tall silhouette landmark!)
  const fobSpan = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.55, 3.8), galvanizedSteelMat);
  fobSpan.position.set(0, 7.8, -28);
  const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.18, 4.2), roofSheetMat);
  fobRoof.position.set(0, 10.55, -28);
  const fobRailFront = new THREE.Mesh(new THREE.BoxGeometry(18.5, 1.25, 0.12), galvanizedSteelMat);
  fobRailFront.position.set(0, 8.65, -26.15);
  const fobRailBack = new THREE.Mesh(new THREE.BoxGeometry(18.5, 1.25, 0.12), galvanizedSteelMat);
  fobRailBack.position.set(0, 8.65, -29.85);
  group.add(fobSpan, fobRoof, fobRailFront, fobRailBack);

  for (const fx of [-6.8, 6.8]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.6, 3.6), galvanizedSteelMat);
    tower.position.set(fx, 5.5, -28);
    // Sloped stair ramp down to platform
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 12.5), concreteMat);
    ramp.position.set(fx + (fx > 0 ? 0.2 : -0.2), 4.4, -35.5);
    ramp.rotation.x = 0.52;
    group.add(tower, ramp);
  }

  // Main Station Heritage Building Facade set back cleanly behind Platform 1 concourse
  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 8.2, 46),
    new THREE.MeshStandardMaterial({ color: '#D6CFC2', roughness: 0.82, metalness: 0.05 })
  );
  bldg.position.set(18.5, 4.6, 6);
  const bldgTrim = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.9, 46.4),
    new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.65 })
  );
  bldgTrim.position.set(18.5, 8.9, 6);
  group.add(bldg, bldgTrim);

  // Adjacent Loop Line + Parked AI Indian Railways Train on Platform 2 side
  if (stop.hasLoopTrain) {
    const aiTrackX = -9.6;
    const aiGroup = new THREE.Group();
    aiGroup.position.set(aiTrackX, 0, -25);
    const aiLocoMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.45, metalness: 0.3 });
    const aiCoachMat = new THREE.MeshStandardMaterial({ color: '#C81E1E', roughness: 0.45, metalness: 0.25 });
    const aiLoco = new THREE.Mesh(new THREE.BoxGeometry(3.05, 2.7, 19.5), aiLocoMat);
    aiLoco.position.set(0, 2.55, 0);
    aiGroup.add(aiLoco);
    for (let c = 1; c <= 6; c++) {
      const coach = new THREE.Mesh(new THREE.BoxGeometry(3.08, 2.6, 22.8), aiCoachMat);
      coach.position.set(0, 2.5, c * 23.6);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 22.4), roofSheetMat);
      roof.position.set(0, 3.9, c * 23.6);
      aiGroup.add(coach, roof);
    }
    group.add(aiGroup);
  }

  return group;
}

// Build 4-Aspect Indian Railways Color-Light Signal Post
export function buildSignalPost(
  signalId: string,
  distanceM: number,
  corridor: RouteCorridor,
  originX: number,
  originY: number,
  originZ: number
): SignalMeshHandle {
  const sample = sampleTrack(corridor, distanceM);
  const group = new THREE.Group();

  // Offset 3.2m to the left of track centerline (standard Indian Railways left-hand signal placement)
  const cosH = Math.cos(sample.heading);
  const sinH = Math.sin(sample.heading);
  const sideX = -cosH * 3.15;
  const sideZ = sinH * 3.15;

  group.position.set(sample.x + sideX - originX, sample.y - originY, sample.z + sideZ - originZ);
  group.rotation.y = sample.heading;

  // Galvanized mast + ladder + concrete base
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), concreteMat);
  base.position.y = 0.28;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 8), galvanizedSteelMat);
  mast.position.y = 3.2;
  const hoodBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.78, 0.42),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.4 })
  );
  hoodBox.position.set(0, 5.45, 0.14);
  group.add(base, mast, hoodBox);

  // 4 Color-Light LED lenses (top to bottom: Green, Yellow-Top, Yellow-Bottom, Red)
  const makeLens = (y: number, color: string) => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#18181B',
      emissive: color,
      emissiveIntensity: 0.05,
      roughness: 0.15,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), mat);
    lens.position.set(0, y, 0.365);
    group.add(lens);
    return mat;
  };

  const greenMat = makeLens(6.05, '#22C55E');
  const yellowTopMat = makeLens(5.65, '#FACC15');
  const redMat = makeLens(5.25, '#EF4444');
  const yellowBotMat = makeLens(4.85, '#FACC15');

  return {
    signalId,
    distanceM,
    group,
    redMat,
    yellowTopMat,
    yellowBotMat,
    greenMat,
  };
}

export function applySignalAspectToLights(handle: SignalMeshHandle, aspect: SignalAspect): void {
  handle.redMat.emissiveIntensity = aspect === 'RED' ? 4.5 : 0.04;
  handle.yellowTopMat.emissiveIntensity = aspect === 'DOUBLE_YELLOW' ? 4.2 : 0.04;
  handle.yellowBotMat.emissiveIntensity = aspect === 'YELLOW' || aspect === 'DOUBLE_YELLOW' ? 4.2 : 0.04;
  handle.greenMat.emissiveIntensity = aspect === 'GREEN' ? 4.5 : 0.04;
}

// Trackside Dynamic Instanced Window Manager (Sleepers, Rails, OHE Masts, Contact Wire, Trees, Whistle Boards, Tunnels/Bridges)
export interface TrackSceneryWindow {
  root: THREE.Group;
  updateAroundDistance: (
    trainDistM: number,
    corridor: RouteCorridor,
    originX: number,
    originY: number,
    originZ: number
  ) => void;
  dispose: () => void;
}

export function createTrackSceneryWindow(isSoftwareGl: boolean): TrackSceneryWindow {
  const root = new THREE.Group();

  // Budgets tuned for crisp visuals & instant SwiftShader + 60fps GPU performance
  const SLEEPER_COUNT = isSoftwareGl ? 220 : 380;
  const RAIL_SEG_COUNT = isSoftwareGl ? 90 : 140;
  const OHE_COUNT = isSoftwareGl ? 28 : 42;
  const TREE_COUNT = isSoftwareGl ? 110 : 210;
  const ARCH_COUNT = isSoftwareGl ? 18 : 28; // Bridge/tunnel portals/arches

  // 1. Concrete Broad-Gauge Sleepers (2.75m wide)
  const sleeperGeo = new THREE.BoxGeometry(2.75, 0.16, 0.28);
  const sleeperMesh = new THREE.InstancedMesh(sleeperGeo, sleeperConcreteMat, SLEEPER_COUNT);
  sleeperMesh.frustumCulled = false;
  root.add(sleeperMesh);

  // 2. Steel Broad-Gauge Rails (Left & Right at ±0.84m, 1676mm gauge)
  const railGeo = new THREE.BoxGeometry(0.1, 0.17, 10.2);
  const railLeftMesh = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  const railRightMesh = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  railLeftMesh.frustumCulled = false;
  railRightMesh.frustumCulled = false;
  root.add(railLeftMesh, railRightMesh);

  // 3. Ballast Roadbed Embankment Segments
  const ballastGeo = new THREE.BoxGeometry(5.6, 0.36, 10.6);
  const ballastMat = new THREE.MeshStandardMaterial({
    color: '#5B534B',
    roughness: 0.94,
    metalness: 0.04,
  });
  const ballastMesh = new THREE.InstancedMesh(ballastGeo, ballastMat, RAIL_SEG_COUNT);
  ballastMesh.frustumCulled = false;
  root.add(ballastMesh);

  // 4. 25kV AC OHE Galvanized Masts + Cantilever Bracket Arms + Contact Wire
  const mastGeo = new THREE.BoxGeometry(0.24, 7.2, 0.24);
  const cantileverGeo = new THREE.BoxGeometry(3.4, 0.12, 0.12);
  const wireGeo = new THREE.BoxGeometry(0.035, 0.035, 50.6);
  const oheMastMesh = new THREE.InstancedMesh(mastGeo, galvanizedSteelMat, OHE_COUNT);
  const oheArmMesh = new THREE.InstancedMesh(cantileverGeo, galvanizedSteelMat, OHE_COUNT);
  const oheWireMesh = new THREE.InstancedMesh(wireGeo, catenaryWireMat, OHE_COUNT);
  oheMastMesh.frustumCulled = false;
  oheArmMesh.frustumCulled = false;
  oheWireMesh.frustumCulled = false;
  root.add(oheMastMesh, oheArmMesh, oheWireMesh);

  // 5. Composite Multi-Part Indian Trees (Trunk InstancedMesh + Layered Canopy InstancedMesh with color tint variation!)
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.8, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5C4033', roughness: 0.92, metalness: 0.02 });
  const canopyGeo = new THREE.DodecahedronGeometry(2.35, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.82, metalness: 0.04 });

  const treeTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_COUNT);
  const treeCanopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, TREE_COUNT);
  treeTrunkMesh.frustumCulled = false;
  treeCanopyMesh.frustumCulled = false;

  const palette = ['#2D5A27', '#3B6E30', '#4A7C38', '#2A4F24', '#567D3A'];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < TREE_COUNT; i++) {
    tmpColor.set(palette[i % palette.length]);
    treeCanopyMesh.setColorAt(i, tmpColor);
  }
  if (treeCanopyMesh.instanceColor) treeCanopyMesh.instanceColor.needsUpdate = true;
  root.add(treeTrunkMesh, treeCanopyMesh);

  // 6. Tunnel Liners & Steel Bridge Girders (Instanced dynamically where track feature === 'tunnel' or 'bridge')
  const tunnelArchGeo = new THREE.BoxGeometry(7.8, 7.6, 12.2);
  const tunnelArchMat = new THREE.MeshStandardMaterial({
    color: '#2B2F36',
    roughness: 0.92,
    metalness: 0.1,
    side: THREE.BackSide,
  });
  const tunnelMesh = new THREE.InstancedMesh(tunnelArchGeo, tunnelArchMat, ARCH_COUNT);
  tunnelMesh.frustumCulled = false;
  root.add(tunnelMesh);

  const bridgeGirderGeo = new THREE.BoxGeometry(0.45, 3.8, 12.2);
  const bridgeMat = new THREE.MeshStandardMaterial({ color: '#7F1D1D', roughness: 0.52, metalness: 0.65 });
  const bridgeLeftMesh = new THREE.InstancedMesh(bridgeGirderGeo, bridgeMat, ARCH_COUNT);
  const bridgeRightMesh = new THREE.InstancedMesh(bridgeGirderGeo, bridgeMat, ARCH_COUNT);
  bridgeLeftMesh.frustumCulled = false;
  bridgeRightMesh.frustumCulled = false;
  root.add(bridgeLeftMesh, bridgeRightMesh);

  // 7. Whistle Board (W/L) & Neutral Section Trackside Markers
  const wlBoardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.95, 0.08),
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getSignboardTexture('W/L', '#FACC15', '#111827'),
      roughness: 0.4,
    })
  );
  wlBoardMesh.visible = false;
  root.add(wlBoardMesh);

  const nsBoardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.95, 0.08),
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getSignboardTexture('DJ', '#DC2626', '#FFFFFF'),
      roughness: 0.4,
    })
  );
  nsBoardMesh.visible = false;
  root.add(nsBoardMesh);

  // Pre-allocated scratch transforms (zero GC in loop)
  const dummy = new THREE.Object3D();
  const hideMat = new THREE.Matrix4().makeScale(0, 0, 0);
  let lastQuantizedS = -999999;
  let lastOriginKey = '';

  const updateAroundDistance = (
    trainDistM: number,
    corridor: RouteCorridor,
    originX: number,
    originY: number,
    originZ: number
  ) => {
    const quantizedS = Math.floor(trainDistM / 20) * 20;
    const originKey = `${originX.toFixed(0)}_${originZ.toFixed(0)}_${corridor.id}`;
    if (quantizedS === lastQuantizedS && originKey === lastOriginKey) return;
    lastQuantizedS = quantizedS;
    lastOriginKey = originKey;

    // A. Update Concrete Sleepers around train (-160m behind to +420m ahead)
    const sleeperStep = 2.0;
    const sleeperStart = Math.floor((trainDistM - 160) / sleeperStep) * sleeperStep;
    for (let i = 0; i < SLEEPER_COUNT; i++) {
      const s = sleeperStart + i * sleeperStep;
      const t = sampleTrack(corridor, s);
      dummy.position.set(t.x - originX, t.y - originY + 0.08, t.z - originZ);
      dummy.rotation.set(t.pitch, t.heading, t.cant, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleeperMesh.setMatrixAt(i, dummy.matrix);
    }
    sleeperMesh.instanceMatrix.needsUpdate = true;

    // B. Update Broad-Gauge Rails & Ballast Segments (-240m behind to +950m ahead)
    const railStep = 10.0;
    const railStart = Math.floor((trainDistM - 240) / railStep) * railStep;
    let tunnelIdx = 0;
    let bridgeIdx = 0;

    for (let i = 0; i < RAIL_SEG_COUNT; i++) {
      const s = railStart + i * railStep;
      const t = sampleTrack(corridor, s);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);

      // Ballast roadbed slightly below sleepers (avoids Z-fighting!)
      dummy.position.set(t.x - originX, t.y - originY - 0.16, t.z - originZ);
      dummy.rotation.set(t.pitch, t.heading, t.cant, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballastMesh.setMatrixAt(i, dummy.matrix);

      // Left Rail (-0.84m lateral)
      dummy.position.set(t.x - cosH * 0.84 - originX, t.y - originY + 0.21, t.z + sinH * 0.84 - originZ);
      dummy.updateMatrix();
      railLeftMesh.setMatrixAt(i, dummy.matrix);

      // Right Rail (+0.84m lateral)
      dummy.position.set(t.x + cosH * 0.84 - originX, t.y - originY + 0.21, t.z - sinH * 0.84 - originZ);
      dummy.updateMatrix();
      railRightMesh.setMatrixAt(i, dummy.matrix);

      // Tunnel Arch / Bridge Girders if this segment has those features
      if (t.feature === 'tunnel' && tunnelIdx < ARCH_COUNT) {
        dummy.position.set(t.x - originX, t.y - originY + 3.85, t.z - originZ);
        dummy.rotation.set(t.pitch, t.heading, 0, 'YXZ');
        dummy.updateMatrix();
        tunnelMesh.setMatrixAt(tunnelIdx++, dummy.matrix);
      } else if (t.feature === 'bridge' && bridgeIdx < ARCH_COUNT) {
        dummy.rotation.set(t.pitch, t.heading, 0, 'YXZ');
        dummy.position.set(t.x - cosH * 2.85 - originX, t.y - originY + 1.8, t.z + sinH * 2.85 - originZ);
        dummy.updateMatrix();
        bridgeLeftMesh.setMatrixAt(bridgeIdx, dummy.matrix);
        dummy.position.set(t.x + cosH * 2.85 - originX, t.y - originY + 1.8, t.z - sinH * 2.85 - originZ);
        dummy.updateMatrix();
        bridgeRightMesh.setMatrixAt(bridgeIdx++, dummy.matrix);
      }
    }
    for (let k = tunnelIdx; k < ARCH_COUNT; k++) tunnelMesh.setMatrixAt(k, hideMat);
    for (let k = bridgeIdx; k < ARCH_COUNT; k++) {
      bridgeLeftMesh.setMatrixAt(k, hideMat);
      bridgeRightMesh.setMatrixAt(k, hideMat);
    }
    ballastMesh.instanceMatrix.needsUpdate = true;
    railLeftMesh.instanceMatrix.needsUpdate = true;
    railRightMesh.instanceMatrix.needsUpdate = true;
    tunnelMesh.instanceMatrix.needsUpdate = true;
    bridgeLeftMesh.instanceMatrix.needsUpdate = true;
    bridgeRightMesh.instanceMatrix.needsUpdate = true;

    // C. Update 25kV AC OHE Masts, Cantilevers & Contact Wire every 50m
    const oheStep = 50;
    const oheStart = Math.floor((trainDistM - 300) / oheStep) * oheStep;
    for (let i = 0; i < OHE_COUNT; i++) {
      const s = oheStart + i * oheStep;
      const t = sampleTrack(corridor, s);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const side = i % 2 === 0 ? 1 : -1;

      // Mast planted 3.1m beside track
      dummy.position.set(
        t.x + cosH * 3.1 * side - originX,
        t.y - originY + 3.55,
        t.z - sinH * 3.1 * side - originZ
      );
      dummy.rotation.set(0, t.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      oheMastMesh.setMatrixAt(i, dummy.matrix);

      // Cantilever arm reaching over track centerline at 5.75m height
      dummy.position.set(
        t.x + cosH * 1.45 * side - originX,
        t.y - originY + 5.78,
        t.z - sinH * 1.45 * side - originZ
      );
      dummy.updateMatrix();
      oheArmMesh.setMatrixAt(i, dummy.matrix);

      // Contact wire span at 5.55m height
      dummy.position.set(t.x - originX, t.y - originY + 5.55, t.z - originZ);
      dummy.rotation.set(t.pitch, t.heading, 0, 'YXZ');
      dummy.updateMatrix();
      oheWireMesh.setMatrixAt(i, dummy.matrix);
    }
    oheMastMesh.instanceMatrix.needsUpdate = true;
    oheArmMesh.instanceMatrix.needsUpdate = true;
    oheWireMesh.instanceMatrix.needsUpdate = true;

    // D. Update Roadside Trees with deterministic scatter, avoiding stations/bridges/tunnels
    const treeStep = 12;
    const treeStart = Math.floor((trainDistM - 220) / treeStep) * treeStep;
    for (let i = 0; i < TREE_COUNT; i++) {
      const s = treeStart + Math.floor(i / 2) * treeStep;
      const t = sampleTrack(corridor, s);
      if (t.feature === 'station' || t.feature === 'bridge' || t.feature === 'tunnel') {
        treeTrunkMesh.setMatrixAt(i, hideMat);
        treeCanopyMesh.setMatrixAt(i, hideMat);
        continue;
      }
      const side = i % 2 === 0 ? 1 : -1;
      const hash = Math.abs(Math.sin(s * 0.137 + i * 19.19));
      const latOffset = 10.5 + hash * 36;
      const scale = 0.85 + (hash * 0.35); // ±15% natural scale variation
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const tx = t.x + cosH * latOffset * side - originX;
      const ty = t.y - originY;
      const tz = t.z - sinH * latOffset * side - originZ;

      dummy.position.set(tx, ty + 1.8 * scale, tz);
      dummy.rotation.set(0, hash * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      treeTrunkMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + 4.4 * scale, tz);
      dummy.scale.set(scale * 1.15, scale * 0.95, scale * 1.15);
      dummy.updateMatrix();
      treeCanopyMesh.setMatrixAt(i, dummy.matrix);
    }
    treeTrunkMesh.instanceMatrix.needsUpdate = true;
    treeCanopyMesh.instanceMatrix.needsUpdate = true;

    // E. Position Nearest Upcoming Whistle Board (W/L) & Neutral Section Marker (DJ)
    const nextWb = corridor.whistleBoards.find(
      (wb) => wb.distanceM > trainDistM - 30 && wb.distanceM < trainDistM + 650
    );
    if (nextWb) {
      const t = sampleTrack(corridor, nextWb.distanceM);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      wlBoardMesh.position.set(t.x - cosH * 3.1 - originX, t.y - originY + 2.1, t.z + sinH * 3.1 - originZ);
      wlBoardMesh.rotation.y = t.heading;
      wlBoardMesh.visible = true;
    } else {
      wlBoardMesh.visible = false;
    }

    const nextNs = corridor.neutralSections.find(
      (ns) => ns.startM > trainDistM - 50 && ns.startM < trainDistM + 650
    );
    if (nextNs) {
      const t = sampleTrack(corridor, nextNs.startM);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      nsBoardMesh.position.set(t.x + cosH * 3.2 - originX, t.y - originY + 2.4, t.z - sinH * 3.2 - originZ);
      nsBoardMesh.rotation.y = t.heading;
      nsBoardMesh.visible = true;
    } else {
      nsBoardMesh.visible = false;
    }
  };

  const dispose = () => {
    sleeperGeo.dispose();
    railGeo.dispose();
    ballastGeo.dispose();
    mastGeo.dispose();
    cantileverGeo.dispose();
    wireGeo.dispose();
    trunkGeo.dispose();
    canopyGeo.dispose();
    tunnelArchGeo.dispose();
    bridgeGirderGeo.dispose();
  };

  return { root, updateAroundDistance, dispose };
}
