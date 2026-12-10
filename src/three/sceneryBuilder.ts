import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  RouteCorridor,
  RouteStationStop,
  SignalAspect,
  sampleTrack,
} from '../sim/routeEngine';
import { getCoachById } from '../data/rollingStock';
import {
  getBallastTextures,
  getCoachPositionLedTexture,
  getCoachSideTextures,
  getConcreteSleeperTextures,
  getIndianBuildingTextures,
  getIrctcStallTexture,
  getMilepostTexture,
  getPlatformTextures,
  getSignboardTexture,
  getStationNameboardTexture,
  getStationPillarTexture,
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

// Helper to safely merge heterogeneous BufferGeometries (normalizing index & attributes)
function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge procedural scenery geometries');
  }
  return merged;
}

const concreteMat = new THREE.MeshStandardMaterial({
  color: '#8B9095',
  roughness: 0.86,
  metalness: 0.06,
});

const darkConcreteMat = new THREE.MeshStandardMaterial({
  color: '#666B70',
  roughness: 0.9,
  metalness: 0.05,
});

const galvanizedSteelMat = new THREE.MeshStandardMaterial({
  color: '#7B8B9E',
  roughness: 0.36,
  metalness: 0.82,
});

const trussSteelMat = new THREE.MeshStandardMaterial({
  color: '#475569',
  roughness: 0.42,
  metalness: 0.78,
});

const roofSheetMat = new THREE.MeshStandardMaterial({
  color: '#3B4C61',
  roughness: 0.48,
  metalness: 0.56,
});

const railSteelMat = new THREE.MeshStandardMaterial({
  color: '#DCE3EC',
  roughness: 0.24,
  metalness: 0.86,
});

const pandrolClipMat = new THREE.MeshStandardMaterial({
  color: '#4F4640',
  roughness: 0.55,
  metalness: 0.72,
});

const catenaryWireMat = new THREE.MeshStandardMaterial({
  color: '#253140',
  roughness: 0.35,
  metalness: 0.85,
});

const ceramicInsulatorMat = new THREE.MeshStandardMaterial({
  color: '#6B3423',
  roughness: 0.22,
  metalness: 0.12,
});

const dustbinGreenMat = new THREE.MeshStandardMaterial({
  color: '#15803D',
  roughness: 0.45,
  metalness: 0.12,
});

const dustbinBlueMat = new THREE.MeshStandardMaterial({
  color: '#1D4ED8',
  roughness: 0.45,
  metalness: 0.12,
});

// Reusable Steel Lattice Canopy Roof Truss Geometry (5.1m wide open Warren truss)
function buildCanopyTrussGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const width = 5.05;
  const depth = 0.54;

  // Lower & upper steel chords
  const lower = new THREE.BoxGeometry(width, 0.065, 0.075);
  lower.translate(0, 0, 0);
  parts.push(lower);

  const upper = new THREE.BoxGeometry(width + 0.1, 0.065, 0.085);
  upper.translate(0, depth, 0);
  parts.push(upper);

  // End vertical posts
  for (const ex of [-width / 2 + 0.04, width / 2 - 0.04]) {
    const post = new THREE.BoxGeometry(0.06, depth, 0.07);
    post.translate(ex, depth / 2, 0);
    parts.push(post);
  }

  // Diagonal Warren V-web struts
  const bays = 8;
  const bayW = width / bays;
  const diagLen = Math.hypot(bayW, depth);
  const diagAngle = Math.atan2(depth, bayW);
  for (let b = 0; b < bays; b++) {
    const x0 = -width / 2 + b * bayW;
    const cx = x0 + bayW * 0.5;
    const strut = new THREE.BoxGeometry(diagLen, 0.042, 0.042);
    strut.rotateZ(b % 2 === 0 ? diagAngle : -diagAngle);
    strut.translate(cx, depth * 0.5, 0);
    parts.push(strut);
  }

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable Trapezoidal Raised Ballast Embankment Geometry with World-Scaled UVs
function buildTrapezoidalBallastGeometry(): THREE.BufferGeometry {
  // Cross-section in XY: flat top 3.4m wide, sloped shoulders down to 6.4m wide base, height 0.48m
  const shape = new THREE.Shape();
  shape.moveTo(-3.2, -0.44);
  shape.lineTo(3.2, -0.44);
  shape.lineTo(1.78, 0.04);
  shape.lineTo(-1.78, 0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 10.4,
    bevelEnabled: false,
    steps: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -5.2);

  // Scale UVs cleanly so crushed granite stone tiles naturally (~3.2m per texture repeat)
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.34, uv.getY(i) * 0.34);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// Reusable Vignoles Steel Rail Profile (flanged foot + web + shiny head crown)
function buildRailProfileGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const len = 10.2;
  const foot = new THREE.BoxGeometry(0.145, 0.032, len);
  foot.translate(0, -0.068, 0);
  const web = new THREE.BoxGeometry(0.038, 0.092, len);
  web.translate(0, -0.008, 0);
  const head = new THREE.BoxGeometry(0.078, 0.052, len);
  head.translate(0, 0.056, 0);
  parts.push(foot, web, head);

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable Pandrol Rail Clip Assembly (4 clips + baseplates per concrete sleeper)
function buildPandrolClipsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const railX of [-0.84, 0.84]) {
    // Steel tie-plate pad beneath rail foot
    const pad = new THREE.BoxGeometry(0.26, 0.022, 0.22);
    pad.translate(railX, 0.088, 0);
    parts.push(pad);

    // Pair of curved Pandrol clip lugs gripping inner & outer rail foot
    for (const dx of [-0.11, 0.11]) {
      const clip = new THREE.BoxGeometry(0.068, 0.052, 0.12);
      clip.translate(railX + dx, 0.112, 0);
      parts.push(clip);
    }
  }
  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable Open Galvanized Steel Lattice OHE Mast Geometry
function buildLatticeOheMastGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mastH = 7.45;

  // Concrete foundation plinth at ground level
  const plinth = new THREE.BoxGeometry(0.54, 0.62, 0.54);
  plinth.translate(0, 0.31, 0);
  parts.push(plinth);

  // Twin vertical H-flange steel chords (open lattice frame)
  for (const fx of [-0.11, 0.11]) {
    const col = new THREE.BoxGeometry(0.055, mastH, 0.16);
    col.translate(fx, mastH / 2 + 0.1, 0);
    parts.push(col);
  }

  // Zig-zag diagonal lattice lacing bars up the mast
  const bays = 12;
  const startY = 0.68;
  const bayH = (mastH - 0.72) / bays;
  const barLen = Math.hypot(0.22, bayH);
  const barAng = Math.atan2(bayH, 0.22);
  for (let b = 0; b < bays; b++) {
    const cy = startY + (b + 0.5) * bayH;
    const bar = new THREE.BoxGeometry(barLen, 0.032, 0.032);
    bar.rotateZ(b % 2 === 0 ? barAng : -barAng);
    bar.translate(0, cy, 0.068);
    parts.push(bar);

    const barBack = new THREE.BoxGeometry(barLen, 0.032, 0.032);
    barBack.rotateZ(b % 2 === 0 ? -barAng : barAng);
    barBack.translate(0, cy, -0.068);
    parts.push(barBack);
  }

  // Top cap plate
  const cap = new THREE.BoxGeometry(0.32, 0.06, 0.24);
  cap.translate(0, mastH + 0.1, 0);
  parts.push(cap);

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable OHE Cantilever & Registration Arm Assembly (origin at mast base, reaches -3.1m to track centerline)
function buildOheCantileverGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Upper stay tube: from mast (x=0, y=6.95) down-angled to messenger saddle (x=-3.1, y=6.45)
  const stayDx = 3.15;
  const stayDy = -0.5;
  const stayLen = Math.hypot(stayDx, stayDy);
  const stay = new THREE.BoxGeometry(stayLen, 0.062, 0.062);
  stay.rotateZ(Math.atan2(stayDy, stayDx));
  stay.translate(-stayDx / 2, 6.7, 0);
  parts.push(stay);

  // Lower main bracket tube: from mast (x=0, y=5.55) angled up to messenger saddle (x=-3.1, y=6.45)
  const brDx = 3.12;
  const brDy = 0.88;
  const brLen = Math.hypot(brDx, brDy);
  const bracket = new THREE.BoxGeometry(brLen, 0.072, 0.072);
  bracket.rotateZ(Math.atan2(brDy, brDx));
  bracket.translate(-brDx / 2, 5.99, 0);
  parts.push(bracket);

  // Registration tube & steady arm reaching down to contact wire at (x=-3.1, y=5.55)
  const regTube = new THREE.BoxGeometry(1.55, 0.048, 0.048);
  regTube.translate(-2.35, 5.72, 0);
  parts.push(regTube);

  const steadyArm = new THREE.BoxGeometry(0.82, 0.036, 0.036);
  steadyArm.rotateZ(0.28);
  steadyArm.translate(-2.72, 5.62, 0);
  parts.push(steadyArm);

  // Vertical messenger dropper clamp at mast cross-section
  const clamp = new THREE.BoxGeometry(0.055, 0.92, 0.055);
  clamp.translate(-3.1, 6.0, 0);
  parts.push(clamp);

  // Mast-side insulator rib drums
  for (const iy of [5.58, 6.92]) {
    const ins = new THREE.CylinderGeometry(0.085, 0.085, 0.36, 8);
    ins.rotateZ(Math.PI / 2);
    ins.translate(-0.28, iy, 0);
    parts.push(ins);
  }

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable 50m 25kV OHE Catenary Span: Contact Wire + Parabolically Sagged Messenger Wire + 7 Vertical Droppers!
function buildOheCatenarySpanGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const spanLen = 50.4;
  const halfSpan = spanLen / 2;
  const contactY = 5.55;
  const messengerMastY = 6.45;
  const messengerMidY = 5.94;
  const sag = messengerMastY - messengerMidY;

  // 1. Lower Horizontal Contact Wire (5.55m height)
  const contactWire = new THREE.BoxGeometry(0.028, 0.028, spanLen);
  contactWire.translate(0, contactY, 0);
  parts.push(contactWire);

  // 2. Parabolically Sagged Upper Messenger Wire (8 crisp straight segments approximating true catenary)
  const segs = 8;
  const dz = spanLen / segs;
  const getMessY = (z: number) => {
    const u = z / halfSpan; // -1..+1
    return messengerMidY + sag * u * u;
  };
  for (let i = 0; i < segs; i++) {
    const z0 = -halfSpan + i * dz;
    const z1 = z0 + dz;
    const y0 = getMessY(z0);
    const y1 = getMessY(z1);
    const dy = y1 - y0;
    const segLen = Math.hypot(dz, dy) + 0.02;
    const seg = new THREE.BoxGeometry(0.026, 0.026, segLen);
    seg.rotateX(-Math.atan2(dy, dz));
    seg.translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
    parts.push(seg);
  }

  // 3. Vertical Dropper Wires connecting Messenger Wire down to Contact Wire
  const dropperZs = [-21, -14, -7, 0, 7, 14, 21];
  for (const z of dropperZs) {
    const topY = getMessY(z);
    const h = Math.max(0.12, topY - contactY);
    const dropper = new THREE.BoxGeometry(0.016, h, 0.016);
    dropper.translate(0, contactY + h / 2, z);
    parts.push(dropper);
  }

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable Trackside Bush / Tall Grass Cluster Geometry (3 layered organic lobes)
function buildBushClusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.DodecahedronGeometry(0.85, 0);
  main.scale(1.25, 0.72, 1.15);
  main.translate(0, 0.42, 0);
  parts.push(main);

  const sub1 = new THREE.DodecahedronGeometry(0.58, 0);
  sub1.scale(1.1, 0.85, 1.0);
  sub1.translate(0.72, 0.34, 0.32);
  parts.push(sub1);

  const sub2 = new THREE.DodecahedronGeometry(0.52, 0);
  sub2.scale(1.0, 0.7, 1.2);
  sub2.translate(-0.66, 0.3, -0.28);
  parts.push(sub2);

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

// Reusable Concrete Railway Boundary Wall Panel (with top coping & pilasters)
function buildBoundaryWallGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const panel = new THREE.BoxGeometry(0.22, 1.75, 9.8);
  panel.translate(0, 0.88, 0);
  parts.push(panel);

  const coping = new THREE.BoxGeometry(0.32, 0.14, 9.9);
  coping.translate(0, 1.78, 0);
  parts.push(coping);

  for (const pz of [-4.8, 0, 4.8]) {
    const post = new THREE.BoxGeometry(0.36, 1.92, 0.34);
    post.translate(0, 0.96, pz);
    parts.push(post);
  }

  const merged = safeMerge(parts);
  for (const p of parts) p.dispose();
  return merged;
}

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
  const aniso = isSoftwareGl ? 1 : 4;
  const enableShadows = !isSoftwareGl;

  group.position.set(sample.x - originX, sample.y - originY, sample.z - originZ);
  group.rotation.y = sample.heading;

  const platLen = stop.platformLengthM;
  const platPbr = getPlatformTextures(aniso);
  const platTopMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: platPbr.map,
    bumpMap: platPbr.bumpMap,
    bumpScale: 0.055,
    roughnessMap: platPbr.roughnessMap,
    roughness: 0.92,
    metalness: 0.08,
  });

  const pillarTex = getStationPillarTexture(aniso);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: pillarTex,
    roughness: 0.65,
    metalness: 0.12,
  });

  const canopyTrussGeo = buildCanopyTrussGeometry();
  const pillarGeo = new THREE.BoxGeometry(0.3, 4.02, 0.3);
  const pillarPlinthGeo = new THREE.BoxGeometry(0.46, 0.44, 0.46);
  const lightBarMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    emissive: '#E0F2FE',
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });

  // Main Platform 1 (Right side, x = +4.85m) & Platform 2 (Left side, x = -4.85m)
  for (const side of [1, -1]) {
    const px = side * 4.85;
    const platDeck = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.15, platLen),
      [concreteMat, concreteMat, platTopMat, concreteMat, concreteMat, concreteMat]
    );
    platDeck.position.set(px, 0.58, 0);
    platDeck.receiveShadow = enableShadows;
    group.add(platDeck);

    // Corrugated steel platform shelter canopy covering central 54% of platform
    const shelterLen = platLen * 0.54;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.35, 0.16, shelterLen), roofSheetMat);
    canopy.position.set(px, 5.2, 0);
    canopy.castShadow = enableShadows;
    canopy.receiveShadow = enableShadows;
    group.add(canopy);

    // Royal-blue canopy fascia trim edge facing track (authentic Indian Railways station aesthetic)
    const fasciaTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.34, shelterLen),
      new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.48, metalness: 0.32 })
    );
    fasciaTrim.position.set(px - side * 2.66, 5.08, 0);
    group.add(fasciaTrim);

    // Longitudinal steel purlins running beneath canopy roof
    for (const dx of [-1.85, 0, 1.85]) {
      const purlin = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.1, shelterLen),
        trussSteelMat
      );
      purlin.position.set(px + dx, 5.06, 0);
      group.add(purlin);
    }

    // Steel Lattice Roof Trusses under canopy every 12m + hanging LED tube lights
    for (let tz = -shelterLen / 2 + 6; tz <= shelterLen / 2 - 6; tz += 12) {
      const truss = new THREE.Mesh(canopyTrussGeo, trussSteelMat);
      truss.position.set(px, 4.56, tz);
      group.add(truss);

      // Hanging platform LED batten light fixture
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 1.6), lightBarMat);
      tube.position.set(px - side * 0.45, 4.5, tz);
      group.add(tube);
    }

    // Concrete Support Pillars with Indian Railways Blue & Yellow Paint Bands
    // (skip z around -24 so the perpendicular yellow station nameboard stays 100% unobstructed!)
    for (let z = -shelterLen / 2 + 12; z <= shelterLen / 2 - 12; z += 18) {
      if (Math.abs(z + 24) < 5.5) continue;
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(px + side * 0.42, 3.16, z);
      p.castShadow = enableShadows;
      p.receiveShadow = enableShadows;
      const plinth = new THREE.Mesh(pillarPlinthGeo, darkConcreteMat);
      plinth.position.set(px + side * 0.42, 1.36, z);
      group.add(p, plinth);
    }

    // Authentic Yellow Indian Railways Station Nameboards (near train nose + both ends of platform!)
    const boardTex = getStationNameboardTexture(stop.station, aniso);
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

      for (const lz of [-2.1, 2.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.5, 0.26), concreteMat);
        leg.position.set(px + side * 1.45, 1.5, bz + lz);
        group.add(leg);
      }
    }

    // Digital Coach Position LED Indicator Boards hanging along platform edge (C1, C2, B1, A1, GEN)
    const coachTags = ['C1', 'C2', 'B1', 'A1', 'GEN', 'ENG'];
    for (let ci = 0; ci < coachTags.length; ci++) {
      const cz = -38 + ci * 18;
      const ledTex = getCoachPositionLedTexture(coachTags[ci], '12302');
      const ledBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.44, 0.16),
        new THREE.MeshBasicMaterial({ map: ledTex })
      );
      ledBox.position.set(px - side * 1.9, 4.38, cz);
      // Twin suspension rods up to canopy truss
      const rodL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 6), trussSteelMat);
      rodL.position.set(px - side * 1.9 - 0.38, 4.86, cz);
      const rodR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 6), trussSteelMat);
      rodR.position.set(px - side * 1.9 + 0.38, 4.86, cz);
      group.add(ledBox, rodL, rodR);
    }

    // Authentic IRCTC Rail Neer & Tea/Snacks Catering Stall on Platform
    const irctcTex = getIrctcStallTexture();
    const stallBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 2.2, 4.4),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.65, metalness: 0.15 })
    );
    stallBody.position.set(px + side * 1.3, 2.25, -8);
    const stallCounter = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 4.45),
      galvanizedSteelMat
    );
    stallCounter.position.set(px + side * 0.42, 2.15, -8);
    const stallFascia = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.72, 4.5),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: irctcTex, roughness: 0.45 })
    );
    stallFascia.position.set(px + side * 1.3, 3.65, -8);
    group.add(stallBody, stallCounter, stallFascia);

    // Slatted Stainless-Steel Platform Benches, Twin Swachh Bharat Dustbins & Waiting Passengers
    const outfitColors = ['#B91C1C', '#E2E8F0', '#1D4ED8', '#D97706', '#0F766E', '#7C3AED'];
    const binBodyGeo = new THREE.CylinderGeometry(0.22, 0.18, 0.72, 10);
    const binLidGeo = new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    for (let bz = -18; bz <= 48; bz += 22) {
      // Multi-part bench (seat + backrest + twin concrete legs)
      const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 2.4), galvanizedSteelMat);
      benchSeat.position.set(px + side * 1.1, 1.62, bz);
      const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 2.4), galvanizedSteelMat);
      benchBack.position.set(px + side * 1.36, 1.88, bz);
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.14), darkConcreteMat);
      legA.position.set(px + side * 1.1, 1.38, bz - 0.92);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.14), darkConcreteMat);
      legB.position.set(px + side * 1.1, 1.38, bz + 0.92);
      group.add(benchSeat, benchBack, legA, legB);

      // Green & Blue Cylindrical Platform Dustbins beside bench
      const binMat = Math.abs(Math.round(bz)) % 44 === 0 ? dustbinBlueMat : dustbinGreenMat;
      const binBody = new THREE.Mesh(binBodyGeo, binMat);
      binBody.position.set(px + side * 1.05, 1.51, bz + 1.85);
      const binLid = new THREE.Mesh(binLidGeo, binMat);
      binLid.position.set(px + side * 1.05, 1.87, bz + 1.85);
      group.add(binBody, binLid);

      // Stylized waiting passenger standing nearby on platform
      const pax = new THREE.Group();
      const shirtColor = outfitColors[Math.abs(Math.round(bz + side * 3)) % outfitColors.length];
      const legs = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.85, 0.22),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.85 })
      );
      legs.position.y = 0.42;
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.65, 0.24),
        new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78 })
      );
      torso.position.y = 1.15;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#8D5524', roughness: 0.7 })
      );
      head.position.y = 1.62;
      pax.add(legs, torso, head);
      pax.position.set(px - side * 0.4, 1.15, bz + 4);
      group.add(pax);
    }
  }

  // Prominent Perpendicular Yellow Multilingual Station Nameboard on Platform 1 (face-on for Camera 4)
  const heroBoardTex = getStationNameboardTexture(stop.station, aniso);
  const heroBoardMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: heroBoardTex,
    roughness: 0.42,
    metalness: 0.08,
  });
  const heroBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.45, 0.16),
    [concreteMat, concreteMat, concreteMat, concreteMat, heroBoardMat, heroBoardMat]
  );
  heroBoard.position.set(5.1, 3.2, -24);
  const heroPostMat = new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.5, metalness: 0.5 });
  const heroPostL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.14), heroPostMat);
  heroPostL.position.set(3.55, 2.4, -24);
  const heroPostR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.14), heroPostMat);
  heroPostR.position.set(6.65, 2.4, -24);
  group.add(heroBoard, heroPostL, heroPostR);

  // Authentic "STOP 24 COACH" White Marker Post beside Track (post ends cleanly below sign plate)
  const stopSignTex = getSignboardTexture('STOP\n24C', '#F8FAFC', '#111827');
  const stopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 1.68, 8), galvanizedSteelMat);
  stopPost.position.set(-2.3, 0.84, -16);
  const stopSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.58, 0.06),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: stopSignTex, roughness: 0.4 })
  );
  stopSign.position.set(-2.3, 1.96, -16);
  group.add(stopPost, stopSign);

  // Elevated Steel Lattice Foot Overbridge (FOB) spanning across tracks & platforms behind the front nose
  const fobSpan = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.48, 3.8), galvanizedSteelMat);
  fobSpan.position.set(0, 7.8, 6);
  const fobRoof = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.18, 4.2), roofSheetMat);
  fobRoof.position.set(0, 10.55, 6);
  group.add(fobSpan, fobRoof);

  // Open steel truss side girders on FOB instead of solid walls
  for (const fz of [7.85, 4.15]) {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.14, 0.12), trussSteelMat);
    topBar.position.set(0, 9.65, fz);
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.1, 0.1), galvanizedSteelMat);
    midBar.position.set(0, 8.8, fz);
    group.add(topBar, midBar);
    for (let x = -8.8; x <= 8.8; x += 2.2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.55, 0.11), trussSteelMat);
      post.position.set(x, 9.25, fz);
      group.add(post);
    }
  }

  for (const fx of [-6.8, 6.8]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.55, 9.6, 3.6), trussSteelMat);
    tower.position.set(fx, 5.5, 6);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 12.5), concreteMat);
    ramp.position.set(fx + (fx > 0 ? 0.2 : -0.2), 4.4, -1.5);
    ramp.rotation.x = 0.52;
    group.add(tower, ramp);
  }

  // Main Station Heritage Building Facade set back cleanly behind Platform 1 concourse
  const bldgTex = getIndianBuildingTextures(aniso);
  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 9.2, 46),
    new THREE.MeshStandardMaterial({
      color: '#EAE0D0',
      map: bldgTex.map,
      bumpMap: bldgTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  bldg.position.set(18.5, 5.1, 6);
  const bldgTrim = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.9, 46.4),
    new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.65 })
  );
  bldgTrim.position.set(18.5, 9.8, 6);
  group.add(bldg, bldgTrim);

  // Adjacent Loop Line + Parked AI Indian Railways Trains on outer platforms (textured LHB & ICF rakes!)
  if (stop.hasLoopTrain) {
    const buildParkedAiRake = (trackX: number, coachTypeId: 'icf_blue' | 'lhb_rajdhani', zStart: number) => {
      const aiGroup = new THREE.Group();
      aiGroup.position.set(trackX, 0, zStart);
      const spec = getCoachById(coachTypeId);
      const coachPbr = getCoachSideTextures(spec, false, aniso);
      const aiSideMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: coachPbr.map,
        bumpMap: coachPbr.bumpMap,
        bumpScale: 0.035,
        roughnessMap: coachPbr.roughnessMap,
        roughness: 0.55,
        metalness: 0.25,
      });
      const aiEndMat = new THREE.MeshStandardMaterial({
        color: spec.primaryColor,
        roughness: 0.5,
        metalness: 0.25,
      });
      const aiMats = [aiSideMat, aiSideMat, roofSheetMat, darkConcreteMat, aiEndMat, aiEndMat];
      for (let c = 0; c <= 5; c++) {
        const coach = new THREE.Mesh(new THREE.BoxGeometry(3.08, 2.62, 22.8), aiMats);
        coach.position.set(0, 2.52, c * 23.6);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.22, 22.4), roofSheetMat);
        roof.position.set(0, 3.92, c * 23.6);
        aiGroup.add(coach, roof);
      }
      group.add(aiGroup);
    };
    buildParkedAiRake(-9.6, 'icf_blue', -30);
    buildParkedAiRake(9.8, 'lhb_rajdhani', -18);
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

  const cosH = Math.cos(sample.heading);
  const sinH = Math.sin(sample.heading);
  const sideX = -cosH * 3.15;
  const sideZ = sinH * 3.15;

  group.position.set(sample.x + sideX - originX, sample.y - originY, sample.z + sideZ - originZ);
  group.rotation.y = sample.heading;

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), concreteMat);
  base.position.y = 0.28;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 8), galvanizedSteelMat);
  mast.position.y = 3.2;
  const hoodBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.78, 0.42),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.52, metalness: 0.42 })
  );
  hoodBox.position.set(0, 5.45, 0.14);
  // Black-and-white striped Indian Railways signal visibility backing plate
  const backingPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 1.96, 0.05),
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.6 })
  );
  backingPlate.position.set(0, 5.45, -0.09);
  group.add(base, mast, hoodBox, backingPlate);

  const makeLens = (y: number, color: string) => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#18181B',
      emissive: color,
      emissiveIntensity: 0.05,
      roughness: 0.15,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), mat);
    lens.position.set(0, y, 0.365);
    // Sun visor hood above each aspect lens
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.155, 0.22, 10, 1, true, -Math.PI * 0.5, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.5, side: THREE.DoubleSide })
    );
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0, y, 0.46);
    group.add(lens, visor);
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

// Trackside Dynamic Instanced Window Manager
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
  const aniso = isSoftwareGl ? 1 : 4;
  const enableShadows = !isSoftwareGl;

  // Budgets tuned for photorealism + instant SwiftShader & 60 FPS GPU performance
  const SLEEPER_COUNT = isSoftwareGl ? 220 : 380;
  const RAIL_SEG_COUNT = isSoftwareGl ? 90 : 140;
  const OHE_COUNT = isSoftwareGl ? 28 : 42;
  const TREE_COUNT = isSoftwareGl ? 110 : 210;
  const BUSH_COUNT = isSoftwareGl ? 120 : 240;
  const WALL_COUNT = isSoftwareGl ? 48 : 84;
  const ARCH_COUNT = isSoftwareGl ? 18 : 28;

  // 1. Textured Concrete Broad-Gauge Sleepers + Instanced Pandrol Rail Clips
  const sleeperPbr = getConcreteSleeperTextures(aniso);
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: sleeperPbr.map,
    bumpMap: sleeperPbr.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.05,
  });
  const sleeperGeo = new THREE.BoxGeometry(2.75, 0.16, 0.28);
  const sleeperMesh = new THREE.InstancedMesh(sleeperGeo, sleeperMat, SLEEPER_COUNT);
  sleeperMesh.frustumCulled = false;
  sleeperMesh.receiveShadow = enableShadows;
  root.add(sleeperMesh);

  const pandrolGeo = buildPandrolClipsGeometry();
  const pandrolMesh = new THREE.InstancedMesh(pandrolGeo, pandrolClipMat, SLEEPER_COUNT);
  pandrolMesh.frustumCulled = false;
  root.add(pandrolMesh);

  // 2. Shiny Metallic Steel Broad-Gauge Vignoles Rails (Left & Right at ±0.84m, 1676mm gauge)
  const railGeo = buildRailProfileGeometry();
  const railLeftMesh = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  const railRightMesh = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  railLeftMesh.frustumCulled = false;
  railRightMesh.frustumCulled = false;
  root.add(railLeftMesh, railRightMesh);

  // 3. Trapezoidal Raised Crushed-Granite Ballast Embankment (Main + Parallel Adjacent Down-Line)
  const ballastGeo = buildTrapezoidalBallastGeometry();
  const ballastTex = getBallastTextures(aniso);
  const ballastMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: ballastTex.map,
    bumpMap: ballastTex.bumpMap,
    bumpScale: 0.12,
    roughnessMap: ballastTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });
  const ballastMesh = new THREE.InstancedMesh(ballastGeo, ballastMat, RAIL_SEG_COUNT);
  ballastMesh.frustumCulled = false;
  ballastMesh.receiveShadow = enableShadows;
  root.add(ballastMesh);

  const adjBallastMesh = new THREE.InstancedMesh(ballastGeo, ballastMat, RAIL_SEG_COUNT);
  const adjRailL = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  const adjRailR = new THREE.InstancedMesh(railGeo, railSteelMat, RAIL_SEG_COUNT);
  adjBallastMesh.frustumCulled = false;
  adjBallastMesh.receiveShadow = enableShadows;
  adjRailL.frustumCulled = false;
  adjRailR.frustumCulled = false;
  root.add(adjBallastMesh, adjRailL, adjRailR);

  // 4. 25kV AC OHE Galvanized Steel Lattice Masts + Registration Cantilevers + Sagged Messenger/Contact/Dropper Spans
  const mastGeo = buildLatticeOheMastGeometry();
  const cantileverGeo = buildOheCantileverGeometry();
  const catenarySpanGeo = buildOheCatenarySpanGeometry();

  const oheMastMesh = new THREE.InstancedMesh(mastGeo, galvanizedSteelMat, OHE_COUNT);
  const oheArmMesh = new THREE.InstancedMesh(cantileverGeo, galvanizedSteelMat, OHE_COUNT);
  const oheCatenarySpanMesh = new THREE.InstancedMesh(catenarySpanGeo, catenaryWireMat, OHE_COUNT);
  // Subtle insulator highlight collar on cantilever masts
  const insulatorGeo = new THREE.CylinderGeometry(0.092, 0.092, 0.3, 8);
  insulatorGeo.rotateZ(Math.PI / 2);
  const oheInsulatorMesh = new THREE.InstancedMesh(insulatorGeo, ceramicInsulatorMat, OHE_COUNT);

  oheMastMesh.frustumCulled = false;
  oheMastMesh.castShadow = enableShadows;
  oheArmMesh.frustumCulled = false;
  oheCatenarySpanMesh.frustumCulled = false;
  oheInsulatorMesh.frustumCulled = false;
  root.add(oheMastMesh, oheArmMesh, oheCatenarySpanMesh, oheInsulatorMesh);

  // 5. Layered Trackside Bushes & Tall Grass Clusters along Embankment Edges
  const bushGeo = buildBushClusterGeometry();
  const bushMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.9,
    metalness: 0.02,
  });
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, BUSH_COUNT);
  bushMesh.frustumCulled = false;
  const bushPalette = ['#3D632B', '#4F7434', '#6E7A38', '#335424', '#8A8245'];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < BUSH_COUNT; i++) {
    tmpColor.set(bushPalette[i % bushPalette.length]);
    bushMesh.setColorAt(i, tmpColor);
  }
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  root.add(bushMesh);

  // 6. Concrete Railway Right-of-Way Boundary Walls
  const wallGeo = buildBoundaryWallGeometry();
  const wallMesh = new THREE.InstancedMesh(wallGeo, concreteMat, WALL_COUNT);
  wallMesh.frustumCulled = false;
  wallMesh.receiveShadow = enableShadows;
  root.add(wallMesh);

  // 7. Composite Multi-Part Indian Trees
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.8, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5C4033', roughness: 0.92, metalness: 0.02 });
  const canopyGeo = new THREE.DodecahedronGeometry(2.35, 1);
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.82, metalness: 0.04 });

  const treeTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_COUNT);
  const treeCanopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, TREE_COUNT);
  treeTrunkMesh.frustumCulled = false;
  treeCanopyMesh.frustumCulled = false;
  treeCanopyMesh.castShadow = enableShadows;

  const palette = ['#2D5A27', '#3B6E30', '#4A7C38', '#2A4F24', '#567D3A'];
  for (let i = 0; i < TREE_COUNT; i++) {
    tmpColor.set(palette[i % palette.length]);
    treeCanopyMesh.setColorAt(i, tmpColor);
  }
  if (treeCanopyMesh.instanceColor) treeCanopyMesh.instanceColor.needsUpdate = true;
  root.add(treeTrunkMesh, treeCanopyMesh);

  // 8. Multi-Story Indian Buildings (Window/Sunshade PBR) + Rooftop Sintex Water Tanks
  const HOUSE_COUNT = isSoftwareGl ? 20 : 38;
  const buildingPbr = getIndianBuildingTextures(aniso);
  const houseGeo = new THREE.BoxGeometry(7.6, 7.6, 6.8);
  const houseMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: buildingPbr.map,
    bumpMap: buildingPbr.bumpMap,
    bumpScale: 0.06,
    roughness: 0.86,
    metalness: 0.05,
  });
  const houseMesh = new THREE.InstancedMesh(houseGeo, houseMat, HOUSE_COUNT);
  houseMesh.frustumCulled = false;
  houseMesh.castShadow = enableShadows;
  houseMesh.receiveShadow = enableShadows;
  const housePalette = ['#E6D8C5', '#D9C2AC', '#EDE5D8', '#D6B89C', '#DFD6C7'];
  for (let i = 0; i < HOUSE_COUNT; i++) {
    tmpColor.set(housePalette[i % housePalette.length]);
    houseMesh.setColorAt(i, tmpColor);
  }
  if (houseMesh.instanceColor) houseMesh.instanceColor.needsUpdate = true;
  root.add(houseMesh);

  // Rooftop Sintex cylindrical water tanks (iconic black & royal-blue tanks atop Indian roofs)
  const waterTankGeo = new THREE.CylinderGeometry(0.68, 0.72, 1.38, 10);
  const waterTankMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.42,
    metalness: 0.15,
  });
  const waterTankMesh = new THREE.InstancedMesh(waterTankGeo, waterTankMat, HOUSE_COUNT);
  waterTankMesh.frustumCulled = false;
  const tankPalette = ['#18181B', '#1D4ED8', '#1F2937', '#2563EB', '#111827'];
  for (let i = 0; i < HOUSE_COUNT; i++) {
    tmpColor.set(tankPalette[i % tankPalette.length]);
    waterTankMesh.setColorAt(i, tmpColor);
  }
  if (waterTankMesh.instanceColor) waterTankMesh.instanceColor.needsUpdate = true;
  root.add(waterTankMesh);

  // 9. Concrete Trackside Kilometer Mileposts (124/4 style)
  const MILEPOST_COUNT = 12;
  const mpGeo = new THREE.BoxGeometry(0.32, 1.05, 0.16);
  const mpMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: getMilepostTexture(124, 4),
    roughness: 0.85,
  });
  const milepostMesh = new THREE.InstancedMesh(mpGeo, mpMat, MILEPOST_COUNT);
  milepostMesh.frustumCulled = false;
  root.add(milepostMesh);

  // 10. Tunnel Liners & Steel Bridge Girders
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

  // 11. Whistle Board (W/L) & Neutral Section Trackside Markers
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

    // A. Update Concrete Sleepers & Pandrol Rail Clips (-160m behind to +420m ahead)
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
      pandrolMesh.setMatrixAt(i, dummy.matrix);
    }
    sleeperMesh.instanceMatrix.needsUpdate = true;
    pandrolMesh.instanceMatrix.needsUpdate = true;

    // B. Update Broad-Gauge Metallic Rails & Trapezoidal Ballast Segments (-240m behind to +950m ahead)
    const railStep = 10.0;
    const railStart = Math.floor((trainDistM - 240) / railStep) * railStep;
    let tunnelIdx = 0;
    let bridgeIdx = 0;

    for (let i = 0; i < RAIL_SEG_COUNT; i++) {
      const s = railStart + i * railStep;
      const t = sampleTrack(corridor, s);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);

      // Trapezoidal ballast embankment (top surface at y = +0.02 right below concrete sleepers!)
      dummy.position.set(t.x - originX, t.y - originY - 0.02, t.z - originZ);
      dummy.rotation.set(t.pitch, t.heading, t.cant, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballastMesh.setMatrixAt(i, dummy.matrix);

      // Left Rail (-0.84m lateral)
      dummy.position.set(t.x - cosH * 0.84 - originX, t.y - originY + 0.24, t.z + sinH * 0.84 - originZ);
      dummy.updateMatrix();
      railLeftMesh.setMatrixAt(i, dummy.matrix);

      // Right Rail (+0.84m lateral)
      dummy.position.set(t.x + cosH * 0.84 - originX, t.y - originY + 0.24, t.z - sinH * 0.84 - originZ);
      dummy.updateMatrix();
      railRightMesh.setMatrixAt(i, dummy.matrix);

      // Adjacent Parallel Broad-Gauge Down-Line Track (-5.4m left lateral, hidden inside stations/tunnels/bridges)
      if (t.feature === 'station' || t.feature === 'tunnel' || t.feature === 'bridge') {
        adjBallastMesh.setMatrixAt(i, hideMat);
        adjRailL.setMatrixAt(i, hideMat);
        adjRailR.setMatrixAt(i, hideMat);
      } else {
        const adjLat = -5.4;
        dummy.position.set(t.x + cosH * adjLat - originX, t.y - originY - 0.02, t.z - sinH * adjLat - originZ);
        dummy.updateMatrix();
        adjBallastMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.set(t.x + cosH * (adjLat - 0.84) - originX, t.y - originY + 0.24, t.z - sinH * (adjLat - 0.84) - originZ);
        dummy.updateMatrix();
        adjRailL.setMatrixAt(i, dummy.matrix);
        dummy.position.set(t.x + cosH * (adjLat + 0.84) - originX, t.y - originY + 0.24, t.z - sinH * (adjLat + 0.84) - originZ);
        dummy.updateMatrix();
        adjRailR.setMatrixAt(i, dummy.matrix);
      }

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
    adjBallastMesh.instanceMatrix.needsUpdate = true;
    adjRailL.instanceMatrix.needsUpdate = true;
    adjRailR.instanceMatrix.needsUpdate = true;
    tunnelMesh.instanceMatrix.needsUpdate = true;
    bridgeLeftMesh.instanceMatrix.needsUpdate = true;
    bridgeRightMesh.instanceMatrix.needsUpdate = true;

    // C. Update 25kV AC OHE Lattice Masts, Cantilevers, Insulators & Sagged Catenary+Dropper Spans every 50m
    const oheStep = 50;
    const oheStart = Math.floor((trainDistM - 300) / oheStep) * oheStep;
    for (let i = 0; i < OHE_COUNT; i++) {
      const s = oheStart + i * oheStep;
      const t = sampleTrack(corridor, s);
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const side = i % 2 === 0 ? 1 : -1;

      const mastX = t.x + cosH * 3.1 * side - originX;
      const mastY = t.y - originY - 0.1;
      const mastZ = t.z - sinH * 3.1 * side - originZ;

      // Lattice Mast planted 3.1m beside track
      dummy.position.set(mastX, mastY, mastZ);
      dummy.rotation.set(0, t.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      oheMastMesh.setMatrixAt(i, dummy.matrix);

      // Cantilever + Registration Arm reaching 3.1m from mast to track centerline (flip 180° on left side)
      dummy.position.set(mastX, mastY, mastZ);
      dummy.rotation.set(0, t.heading + (side > 0 ? 0 : Math.PI), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      oheArmMesh.setMatrixAt(i, dummy.matrix);

      // Ceramic HV insulator collar near mast top bracket
      dummy.position.set(
        t.x + cosH * 2.82 * side - originX,
        t.y - originY + 6.82,
        t.z - sinH * 2.82 * side - originZ
      );
      dummy.rotation.set(0, t.heading, 0);
      dummy.updateMatrix();
      oheInsulatorMesh.setMatrixAt(i, dummy.matrix);

      // Full 50m Catenary Span centered midway between mast s and mast s+50 (contact wire + sagged messenger + 7 droppers!)
      const midT = sampleTrack(corridor, s + oheStep * 0.5);
      dummy.position.set(midT.x - originX, midT.y - originY, midT.z - originZ);
      dummy.rotation.set(midT.pitch, midT.heading, 0, 'YXZ');
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      oheCatenarySpanMesh.setMatrixAt(i, dummy.matrix);
    }
    oheMastMesh.instanceMatrix.needsUpdate = true;
    oheArmMesh.instanceMatrix.needsUpdate = true;
    oheInsulatorMesh.instanceMatrix.needsUpdate = true;
    oheCatenarySpanMesh.instanceMatrix.needsUpdate = true;

    // D. Layered Trackside Bushes / Tall Grass Clusters along Embankment Verge
    const bushStep = 8;
    const bushStart = Math.floor((trainDistM - 160) / bushStep) * bushStep;
    for (let i = 0; i < BUSH_COUNT; i++) {
      const s = bushStart + Math.floor(i / 2) * bushStep;
      const t = sampleTrack(corridor, s);
      if (t.feature === 'station' || t.feature === 'bridge' || t.feature === 'tunnel') {
        bushMesh.setMatrixAt(i, hideMat);
        continue;
      }
      const side = i % 2 === 0 ? 1 : -1;
      const hash = Math.abs(Math.sin(s * 0.31 + i * 7.13));
      // Keep right side clear of ballast (>4.4m) and left side clear of parallel track (>9.2m)
      const latOffset = side > 0 ? 4.4 + hash * 6.5 : 9.4 + hash * 6.5;
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const sc = 0.72 + hash * 0.75;
      dummy.position.set(
        t.x + cosH * latOffset * side - originX,
        t.y - originY - 0.35,
        t.z - sinH * latOffset * side - originZ
      );
      dummy.rotation.set(0, hash * Math.PI * 2, 0);
      dummy.scale.set(sc * 1.15, sc * 0.85, sc);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(i, dummy.matrix);
    }
    bushMesh.instanceMatrix.needsUpdate = true;

    // E. Concrete Railway Boundary Walls along Right-of-Way
    const wallStep = 10;
    const wallStart = Math.floor((trainDistM - 140) / wallStep) * wallStep;
    for (let i = 0; i < WALL_COUNT; i++) {
      const s = wallStart + Math.floor(i / 2) * wallStep;
      const t = sampleTrack(corridor, s);
      // Intermittent boundary walls (skip stations, bridges, tunnels, and natural countryside gaps)
      const hasWall = Math.sin(s * 0.0085) > -0.25;
      if (!hasWall || t.feature === 'station' || t.feature === 'bridge' || t.feature === 'tunnel') {
        wallMesh.setMatrixAt(i, hideMat);
        continue;
      }
      const side = i % 2 === 0 ? 1 : -1;
      const lat = side > 0 ? 10.6 : 15.2;
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      dummy.position.set(
        t.x + cosH * lat * side - originX,
        t.y - originY - 0.38,
        t.z - sinH * lat * side - originZ
      );
      dummy.rotation.set(0, t.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallMesh.setMatrixAt(i, dummy.matrix);
    }
    wallMesh.instanceMatrix.needsUpdate = true;

    // F. Roadside Indian Trees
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
      const latOffset = (side > 0 ? 13.5 : 18.0) + hash * 38;
      const scale = 0.85 + hash * 0.4;
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const tx = t.x + cosH * latOffset * side - originX;
      const ty = t.y - originY - 0.25;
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

    // G. Multi-Story Indian Town Buildings + Rooftop Water Tanks
    const houseStep = 48;
    const houseStart = Math.floor((trainDistM - 240) / houseStep) * houseStep;
    for (let i = 0; i < HOUSE_COUNT; i++) {
      const s = houseStart + i * houseStep;
      const t = sampleTrack(corridor, s);
      if (t.feature === 'station' || t.feature === 'bridge' || t.feature === 'tunnel') {
        houseMesh.setMatrixAt(i, hideMat);
        waterTankMesh.setMatrixAt(i, hideMat);
        continue;
      }
      const side = i % 2 === 0 ? 1 : -1;
      const hash = Math.abs(Math.sin(s * 0.083 + 4.7));
      const lat = (side > 0 ? 22 : 27) + hash * 34;
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      const sx = 0.82 + hash * 0.58;
      const sy = 0.65 + (Math.abs(Math.cos(s * 0.17)) * 0.72); // 2 to 3 stories
      const sz = 0.82 + hash * 0.55;
      const hx = t.x + cosH * lat * side - originX;
      const hy = t.y - originY - 0.35;
      const hz = t.z - sinH * lat * side - originZ;
      const bldgH = 7.6 * sy;

      dummy.position.set(hx, hy + bldgH * 0.5, hz);
      dummy.rotation.set(0, t.heading + hash * 0.32, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      houseMesh.setMatrixAt(i, dummy.matrix);

      // Rooftop Sintex cylindrical water tank perched neatly on roof slab
      dummy.position.set(hx + (hash - 0.5) * 1.6, hy + bldgH + 0.66, hz + (hash - 0.5) * 1.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      waterTankMesh.setMatrixAt(i, dummy.matrix);
    }
    houseMesh.instanceMatrix.needsUpdate = true;
    waterTankMesh.instanceMatrix.needsUpdate = true;

    // H. Concrete Mileposts every 100m beside left ballast verge
    const mpStep = 100;
    const mpStart = Math.floor((trainDistM - 200) / mpStep) * mpStep;
    for (let i = 0; i < MILEPOST_COUNT; i++) {
      const s = mpStart + i * mpStep;
      const t = sampleTrack(corridor, s);
      if (t.feature === 'station' || t.feature === 'tunnel') {
        milepostMesh.setMatrixAt(i, hideMat);
        continue;
      }
      const cosH = Math.cos(t.heading);
      const sinH = Math.sin(t.heading);
      dummy.position.set(t.x - cosH * 3.55 - originX, t.y - originY + 0.45, t.z + sinH * 3.55 - originZ);
      dummy.rotation.set(0, t.heading + 0.25, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      milepostMesh.setMatrixAt(i, dummy.matrix);
    }
    milepostMesh.instanceMatrix.needsUpdate = true;

    // I. Position Nearest Upcoming Whistle Board (W/L) & Neutral Section Marker (DJ)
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
    sleeperMat.dispose();
    pandrolGeo.dispose();
    railGeo.dispose();
    ballastGeo.dispose();
    ballastMat.dispose();
    mastGeo.dispose();
    cantileverGeo.dispose();
    catenarySpanGeo.dispose();
    insulatorGeo.dispose();
    bushGeo.dispose();
    bushMat.dispose();
    wallGeo.dispose();
    trunkGeo.dispose();
    trunkMat.dispose();
    canopyGeo.dispose();
    canopyMat.dispose();
    houseGeo.dispose();
    houseMat.dispose();
    waterTankGeo.dispose();
    waterTankMat.dispose();
    mpGeo.dispose();
    mpMat.dispose();
    tunnelArchGeo.dispose();
    tunnelArchMat.dispose();
    bridgeGirderGeo.dispose();
    bridgeMat.dispose();
  };

  return { root, updateAroundDistance, dispose };
}
