import * as THREE from 'three';
import { CoachSpec, LocoLivery, LocomotiveSpec } from '../data/rollingStock';
import {
  LiveCanvasHandle,
  createCenterCabDisplayCanvas,
  createKavachDmiCanvas,
  getCabDeskTextures,
  getCabDialTexture,
  getCabSwitchPanelTexture,
  getCoachSideTextures,
  getContactShadowTexture,
  getLocoFrontTexture,
  getLocoSideTextures,
  getWhitePressureDialTexture,
} from './textures';

export interface AnimatedLocoHandles {
  group: THREE.Group;
  exteriorHullGroup: THREE.Group;
  pantographUpperArm?: THREE.Group;
  pantographLowerArm?: THREE.Group;
  pantographPanHead?: THREE.Mesh;
  rearPantoUpper?: THREE.Group;
  rearPantoLower?: THREE.Group;
  rearPantoHead?: THREE.Mesh;
  wheels: THREE.Mesh[];
  headlightMeshes: THREE.Mesh[];
  headlightCone?: THREE.Mesh;
  flasherMesh?: THREE.Mesh;
  // Detailed 3D Cab interior animated instruments (Camera 1 matching Reference Image 1)
  cabGroup: THREE.Group;
  speedNeedle: THREE.Object3D;
  bpNeedle: THREE.Object3D;
  fpNeedle: THREE.Object3D;
  bcNeedle: THREE.Object3D;
  mrNeedle: THREE.Object3D;
  teNeedle: THREE.Object3D;
  throttleLever: THREE.Object3D;
  reverserLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  locoBrakeLever: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  kavachLedMesh: THREE.Mesh;
  centerDisplay: LiveCanvasHandle;
  kavachDisplay: LiveCanvasHandle;
}

export interface AnimatedCoachHandles {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  bodyMaterial?: THREE.MeshStandardMaterial;
}

// Shared reusable flanged steel railway wheel (LatheGeometry profile: hub, recessed web, tread & inner flange!)
const sharedWheelGeo = (() => {
  const pts = [
    new THREE.Vector2(0.08, -0.075),
    new THREE.Vector2(0.18, -0.075),
    new THREE.Vector2(0.22, -0.045),
    new THREE.Vector2(0.41, -0.045),
    new THREE.Vector2(0.44, -0.072),
    new THREE.Vector2(0.515, -0.072), // outer tread rim
    new THREE.Vector2(0.525, 0.048),  // tapered running tread
    new THREE.Vector2(0.568, 0.062),  // inner broad-gauge wheel flange peak
    new THREE.Vector2(0.568, 0.082),
    new THREE.Vector2(0.44, 0.082),
    new THREE.Vector2(0.41, 0.045),
    new THREE.Vector2(0.22, 0.045),
    new THREE.Vector2(0.18, 0.075),
    new THREE.Vector2(0.08, 0.075),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
})();

const sharedBrakeDiscGeo = (() => {
  const geo = new THREE.CylinderGeometry(0.32, 0.32, 0.045, 14);
  geo.rotateZ(Math.PI / 2);
  return geo;
})();

const sharedAxleGeo = new THREE.CylinderGeometry(0.085, 0.085, 1.86, 10);
sharedAxleGeo.rotateZ(Math.PI / 2);
const sharedBufferGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.34, 12);
sharedBufferGeo.rotateX(Math.PI / 2);

// Chamfered, sloped aerodynamic WAP-7 / electric locomotive nose profile (ExtrudeGeometry!)
const sharedSlopedNoseGeo = (() => {
  const shape = new THREE.Shape();
  // 2D cross-section in (Z, Y) plane: z=0 at cab bulkhead back, protruding toward -Z (front)
  shape.moveTo(0, 0);
  shape.lineTo(1.12, 0.05);   // lower skirt lip
  shape.lineTo(1.24, 0.72);   // angled nose bumper belt
  shape.lineTo(0.92, 2.24);   // sloped windshield face
  shape.lineTo(0.54, 2.52);   // chamfered forehead roof brow
  shape.lineTo(0, 2.52);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.86,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
    steps: 1,
  });
  // Center extruded width along X (-1.43 .. +1.43) and align nose pointing toward -Z
  geo.translate(0, 0, -1.43);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
})();

const darkSteelMat = new THREE.MeshStandardMaterial({
  color: '#1E242D',
  roughness: 0.44,
  metalness: 0.78,
});

const forgedIronMat = new THREE.MeshStandardMaterial({
  color: '#2B333E',
  roughness: 0.56,
  metalness: 0.68,
});

const chromeSteelMat = new THREE.MeshStandardMaterial({
  color: '#D8E0EA',
  roughness: 0.22,
  metalness: 0.9,
});

const brakeDiscMat = new THREE.MeshStandardMaterial({
  color: '#94A3B8',
  roughness: 0.32,
  metalness: 0.85,
});

const coilSpringMat = new THREE.MeshStandardMaterial({
  color: '#CBD5E1',
  roughness: 0.3,
  metalness: 0.82,
});

const glassMat = new THREE.MeshPhysicalMaterial({
  color: '#0B1726',
  roughness: 0.08,
  metalness: 0.2,
  clearcoat: 1.0,
  clearcoatRoughness: 0.06,
  transparent: true,
  opacity: 0.78,
});

const rubberMat = new THREE.MeshStandardMaterial({
  color: '#15171B',
  roughness: 0.92,
  metalness: 0.04,
});

const copperBusbarMat = new THREE.MeshStandardMaterial({
  color: '#B45309',
  roughness: 0.28,
  metalness: 0.88,
});

const porcelainInsulatorMat = new THREE.MeshStandardMaterial({
  color: '#7C2D12',
  roughness: 0.22,
  metalness: 0.12,
});

// Open-Frame Multi-Part Steel Bogie (Longitudinal Side Beams, Bolster, Helical Coil Springs, Brake Discs & Flanged LatheGeometry Wheels)
function buildBogie(axleCount: 2 | 3, wheelsOut: THREE.Mesh[]): THREE.Group {
  const bogie = new THREE.Group();
  const frameLen = axleCount === 3 ? 4.35 : 3.05;

  // Open steel twin longitudinal side beams (leaving axles, springs & brake discs clearly visible!)
  for (const sx of [-1.05, 1.05]) {
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, frameLen), forgedIronMat);
    sideBeam.position.set(sx, 0.64, 0);
    sideBeam.castShadow = true;
    bogie.add(sideBeam);

    // Secondary suspension twin helical coil spring dampers (stacked rings for realistic coil silhouette)
    for (const sz of [-0.22, 0.22]) {
      for (let r = 0; r < 4; r++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 6, 12), coilSpringMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(sx, 0.78 + r * 0.075, sz);
        bogie.add(coil);
      }
    }
  }

  // Front, center bolster & rear open cross-transoms
  for (const tz of [-frameLen * 0.45, 0, frameLen * 0.45]) {
    const transom = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, tz === 0 ? 0.3 : 0.18, tz === 0 ? 0.56 : 0.2),
      darkSteelMat
    );
    transom.position.set(0, 0.66, tz);
    bogie.add(transom);
  }

  // Broad-gauge 1676mm wheelsets with flanged LatheGeometry steel wheels, axle-boxes & ventilated brake discs!
  const zOffsets = axleCount === 3 ? [-1.58, 0, 1.58] : [-1.08, 1.08];
  for (const zOff of zOffsets) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 0.52, zOff);

    const axle = new THREE.Mesh(sharedAxleGeo, darkSteelMat);
    wheelGroup.add(axle);

    // Flanged Left & Right Wheels (mirrored so inner flanges hug the inner rail edges!)
    const leftWheel = new THREE.Mesh(sharedWheelGeo, chromeSteelMat);
    leftWheel.position.x = -0.84;
    leftWheel.castShadow = true;
    wheelGroup.add(leftWheel);
    wheelsOut.push(leftWheel);

    const rightWheel = new THREE.Mesh(sharedWheelGeo, chromeSteelMat);
    rightWheel.position.x = 0.84;
    rightWheel.rotation.y = Math.PI;
    rightWheel.castShadow = true;
    wheelGroup.add(rightWheel);
    wheelsOut.push(rightWheel);

    // Dual ventilated brake discs inboard of each wheel
    for (const bx of [-0.52, 0.52]) {
      const disc = new THREE.Mesh(sharedBrakeDiscGeo, brakeDiscMat);
      disc.position.x = bx;
      wheelGroup.add(disc);
    }

    // Outer primary axle-box housings + coil spring cups
    for (const ax of [-1.08, 1.08]) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.28), darkSteelMat);
      box.position.set(ax, 0.52, zOff);
      bogie.add(box);
    }

    bogie.add(wheelGroup);
  }

  return bogie;
}

function buildPantograph(): {
  root: THREE.Group;
  lowerArm: THREE.Group;
  upperArm: THREE.Group;
  panHead: THREE.Mesh;
} {
  const root = new THREE.Group();
  const pantoMat = new THREE.MeshStandardMaterial({
    color: '#DC2626',
    roughness: 0.35,
    metalness: 0.65,
  });
  const insulatorMat = new THREE.MeshStandardMaterial({
    color: '#78350F',
    roughness: 0.28,
    metalness: 0.15,
  });

  // Ceramic roof insulators + base frame
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.6), darkSteelMat);
  root.add(base);
  for (const ix of [-0.55, 0.55]) {
    for (const iz of [-0.6, 0.6]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 8), insulatorMat);
      ins.position.set(ix, 0.14, iz);
      root.add(ins);
    }
  }

  // Lower articulated arm
  const lowerArm = new THREE.Group();
  lowerArm.position.set(0, 0.26, 0.5);
  const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.75), pantoMat);
  lowerBar.position.set(0, 0, -0.85);
  lowerArm.add(lowerBar);
  root.add(lowerArm);

  // Upper articulated arm
  const upperArm = new THREE.Group();
  upperArm.position.set(0, 0, -1.7);
  const upperBarL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.8), pantoMat);
  upperBarL.position.set(-0.28, 0, 0.88);
  const upperBarR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.8), pantoMat);
  upperBarR.position.set(0.28, 0, 0.88);
  upperArm.add(upperBarL, upperBarR);
  lowerArm.add(upperArm);

  // Carbon contact collector bow (pan head) with twin strips & upturned contact horns
  const panHead = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.055, 0.24), chromeSteelMat);
  panHead.position.set(0, 0.055, 1.72);
  for (const hz of [-0.08, 0.08]) {
    const carbonStrip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.032, 0.045), rubberMat);
    carbonStrip.position.set(0, 0.036, hz);
    panHead.add(carbonStrip);
  }
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.08), pantoMat);
    horn.position.set(side * 0.98, -0.04, 0);
    horn.rotation.z = side * -0.45;
    panHead.add(horn);
  }
  upperArm.add(panHead);

  return { root, lowerArm, upperArm, panHead };
}

function buildCabInterior(loco: LocomotiveSpec, livery: LocoLivery, frontZ: number): {
  cabGroup: THREE.Group;
  speedNeedle: THREE.Object3D;
  bpNeedle: THREE.Object3D;
  fpNeedle: THREE.Object3D;
  bcNeedle: THREE.Object3D;
  mrNeedle: THREE.Object3D;
  teNeedle: THREE.Object3D;
  throttleLever: THREE.Object3D;
  reverserLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  locoBrakeLever: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  kavachLedMesh: THREE.Mesh;
  centerDisplay: LiveCanvasHandle;
  kavachDisplay: LiveCanvasHandle;
} {
  const cabGroup = new THREE.Group();
  // Positioned right inside the front cab facing -Z (forward along track)
  cabGroup.position.set(0, 2.25, frontZ + 1.55);

  // Brushed & subtly weathered gunmetal PBR desk material (Color + Bump + Roughness)
  const deskPbr = getCabDeskTextures(4);
  const deskMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: deskPbr.map,
    bumpMap: deskPbr.bumpMap,
    bumpScale: 0.015,
    roughnessMap: deskPbr.roughnessMap,
    roughness: 0.82,
    metalness: 0.46,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: '#D8DEE6',
    map: deskPbr.map,
    bumpMap: deskPbr.bumpMap,
    bumpScale: 0.01,
    roughness: 0.52,
    metalness: 0.52,
  });
  const cabFrameMat = new THREE.MeshStandardMaterial({
    color: '#46505B',
    roughness: 0.65,
    metalness: 0.32,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#C99A3B',
    roughness: 0.24,
    metalness: 0.88,
  });
  const redGripMat = new THREE.MeshStandardMaterial({
    color: '#991B1B',
    roughness: 0.38,
    metalness: 0.18,
  });
  const gaugeBezelMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.24,
    metalness: 0.88,
  });
  const gaugeGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#E0F2FE',
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });

  // Main angled metallic loco pilot control desk (Reference Image 1 wrap-around cockpit!)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.72, 1.04), deskMat);
  desk.position.set(0, -0.36, -0.44);
  cabGroup.add(desk);

  // Slanted instrument backing panel sits cleanly BEHIND all gauges/screens (front face at z = -0.74)
  const upperDash = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.5, 0.18), panelMat);
  upperDash.position.set(0, 0.21, -0.84);
  upperDash.rotation.x = -0.24;
  cabGroup.add(upperDash);

  // Dash top cowl glare shield sitting cleanly above the upper fascia
  const glareShield = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.05, 0.36), deskMat);
  glareShield.position.set(0, 0.45, -0.86);
  cabGroup.add(glareShield);

  // Subtle cockpit interior fill light so gauges, switch plate, metallic bezels & brass A-9/SA-9 handles read crisply
  const cabLight = new THREE.PointLight('#F8FAFC', 0.95, 4.5);
  cabLight.position.set(0.05, 0.85, 0.25);
  cabGroup.add(cabLight);

  // Cab left, right & center windshield mullions + full dark rubber window gaskets
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.52, 0.16), cabFrameMat);
  leftPillar.position.set(-1.26, 0.94, -0.92);
  leftPillar.rotation.z = -0.14;
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.52, 0.16), cabFrameMat);
  rightPillar.position.set(1.26, 0.94, -0.92);
  rightPillar.rotation.z = 0.14;
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.48, 0.14), cabFrameMat);
  centerMullion.position.set(-0.24, 0.94, -0.94);
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 1.7), cabFrameMat);
  roofHeader.position.set(0, 1.64, -0.2);

  // Heavy dark rubber windshield frame gaskets (top, bottom, center & side jambs!)
  const gasketTop = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.065, 0.09), rubberMat);
  gasketTop.position.set(0, 1.5, -0.94);
  const gasketBot = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.065, 0.09), rubberMat);
  gasketBot.position.set(0, 0.44, -0.94);
  const gasketCenter = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.12, 0.09), rubberMat);
  gasketCenter.position.set(-0.24, 0.97, -0.94);
  const gasketLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.16, 0.09), rubberMat);
  gasketLeft.position.set(-1.17, 0.97, -0.93);
  gasketLeft.rotation.z = -0.14;
  const gasketRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.16, 0.09), rubberMat);
  gasketRight.position.set(1.17, 0.97, -0.93);
  gasketRight.rotation.z = 0.14;

  // Subtle forward nose apron visible just below the lower windshield sill
  const noseApron = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 0.7), deskMat);
  noseApron.position.set(0, 0.22, -1.24);
  // Subtle physically reflective windshield glass pane (catches PMREM sky reflection!)
  const windshieldPane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.58, 1.06),
    new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      roughness: 0.05,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    })
  );
  windshieldPane.position.set(0, 0.96, -0.94);
  cabGroup.add(
    leftPillar,
    rightPillar,
    centerMullion,
    roofHeader,
    gasketTop,
    gasketBot,
    gasketCenter,
    gasketLeft,
    gasketRight,
    noseApron,
    windshieldPane
  );

  // ---- LEFT PANEL: 4 White-Faced Analog Pressure Gauges (BP, FP, BC, MR) with Metallic Bezels & Glass + Switch Row ----
  const leftPanelGroup = new THREE.Group();
  leftPanelGroup.position.set(-0.88, 0.19, -0.64);
  leftPanelGroup.rotation.y = 0.22;
  leftPanelGroup.rotation.x = -0.24;
  cabGroup.add(leftPanelGroup);

  const switchPlateTex = getCabSwitchPanelTexture(loco, livery);
  const switchPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.44),
    new THREE.MeshStandardMaterial({ map: switchPlateTex, roughness: 0.48, metalness: 0.42 })
  );
  leftPanelGroup.add(switchPlate);

  const whiteBezelGeo = new THREE.TorusGeometry(0.089, 0.009, 8, 24);
  const whiteGlassGeo = new THREE.CircleGeometry(0.086, 20);
  const makeWhitePressureGauge = (x: number, label: string, maxVal: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.055, 0.014);
    const dialTex = getWhitePressureDialTexture(label, maxVal);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.088, 22),
      new THREE.MeshBasicMaterial({ map: dialTex })
    );
    g.add(face);
    // Gleaming metallic bezel rim + reflective glass lens
    const bezel = new THREE.Mesh(whiteBezelGeo, gaugeBezelMat);
    bezel.position.z = 0.006;
    g.add(bezel);
    const lens = new THREE.Mesh(whiteGlassGeo, gaugeGlassMat);
    lens.position.z = 0.011;
    g.add(lens);

    const pivot = new THREE.Group();
    pivot.position.z = 0.007;
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.009, 0.066, 0.005),
      new THREE.MeshBasicMaterial({ color: '#111827' })
    );
    needle.position.y = 0.026;
    pivot.add(needle);
    g.add(pivot);
    leftPanelGroup.add(g);
    return pivot;
  };

  const bpNeedle = makeWhitePressureGauge(-0.33, 'BP', 12);
  const fpNeedle = makeWhitePressureGauge(-0.11, 'FP', 12);
  const bcNeedle = makeWhitePressureGauge(0.11, 'BC', 12);
  const mrNeedle = makeWhitePressureGauge(0.33, 'MR', 12);

  // Tactile switch studs & indicator lamps across bottom of left panel
  const switchColors = ['#CBD5E1', '#DC2626', '#1E293B', '#F59E0B', '#22C55E', '#CBD5E1', '#CBD5E1', '#DC2626'];
  for (let i = 0; i < 8; i++) {
    const sw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.02, 0.024, 10),
      new THREE.MeshStandardMaterial({ color: switchColors[i], roughness: 0.32, metalness: 0.55 })
    );
    sw.rotation.x = Math.PI / 2;
    sw.position.set(-0.39 + i * 0.112, -0.145, 0.015);
    leftPanelGroup.add(sw);
  }

  // ---- CENTER DIGITAL DISPLAY (Speed Arc + 25.2 kV + kN + Status Pills) ----
  const centerDisplay = createCenterCabDisplayCanvas();
  const centerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.04), darkSteelMat);
  centerBezel.position.set(-0.14, 0.21, -0.68);
  centerBezel.rotation.x = -0.24;
  cabGroup.add(centerBezel);

  const centerScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.3),
    new THREE.MeshBasicMaterial({ map: centerDisplay.texture })
  );
  centerScreen.position.set(-0.14, 0.21, -0.658);
  centerScreen.rotation.x = -0.24;
  cabGroup.add(centerScreen);

  // ---- CENTER-RIGHT TWIN ANALOG DIALS (Speed km/h & Tractive Effort kN with Metallic Bezels & Glass!) ----
  const blackBezelGeo = new THREE.TorusGeometry(0.096, 0.01, 8, 24);
  const blackGlassGeo = new THREE.CircleGeometry(0.093, 20);
  const makeBlackAnalogGauge = (x: number, title: string, unit: string, maxVal: number, step: number, accent: string) => {
    const holder = new THREE.Group();
    holder.position.set(x, 0.25, -0.66);
    holder.rotation.x = -0.24;

    const dialTex = getCabDialTexture(title, unit, maxVal, step, accent);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.095, 22),
      new THREE.MeshBasicMaterial({ map: dialTex })
    );
    holder.add(face);

    const bezel = new THREE.Mesh(blackBezelGeo, gaugeBezelMat);
    bezel.position.z = 0.006;
    holder.add(bezel);
    const lens = new THREE.Mesh(blackGlassGeo, gaugeGlassMat);
    lens.position.z = 0.012;
    holder.add(lens);

    const needlePivot = new THREE.Group();
    needlePivot.position.z = 0.008;
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.009, 0.072, 0.005),
      new THREE.MeshBasicMaterial({ color: '#F8FAFC' })
    );
    needle.position.y = 0.028;
    needlePivot.add(needle);
    holder.add(needlePivot);
    cabGroup.add(holder);
    return needlePivot;
  };

  const speedNeedle = makeBlackAnalogGauge(0.24, 'SPEED', 'km/h', Math.max(160, loco.maxSpeedKmh), 20, '#22C55E');
  const teNeedle = makeBlackAnalogGauge(0.45, 'TRACTION', 'kN', Math.max(400, loco.maxTractiveEffortKn), 100, '#38BDF8');

  // Row of status indicator lamps under twin analog dials
  const lampHex = ['#22C55E', '#38BDF8', '#F59E0B', '#FACC15', '#CBD5E1'];
  for (let i = 0; i < lampHex.length; i++) {
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.016, 10),
      new THREE.MeshStandardMaterial({ color: lampHex[i], emissive: lampHex[i], emissiveIntensity: 0.65 })
    );
    lamp.rotation.x = Math.PI / 2 - 0.24;
    lamp.position.set(0.18 + i * 0.08, 0.09, -0.62);
    cabGroup.add(lamp);
  }

  // ---- RIGHT KAVACH DMI DISPLAY + EMERGENCY STOP MUSHROOM BUTTON (Image 1!) ----
  const kavachDisplay = createKavachDmiCanvas();
  const kavachBezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.04), darkSteelMat);
  kavachBezel.position.set(0.84, 0.21, -0.66);
  kavachBezel.rotation.y = -0.14;
  kavachBezel.rotation.x = -0.24;
  cabGroup.add(kavachBezel);

  const kavachScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.28),
    new THREE.MeshBasicMaterial({ map: kavachDisplay.texture })
  );
  kavachScreen.position.set(0.836, 0.21, -0.638);
  kavachScreen.rotation.y = -0.14;
  kavachScreen.rotation.x = -0.24;
  cabGroup.add(kavachScreen);

  const kavachLedMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.032, 0.028, 12),
    new THREE.MeshBasicMaterial({ color: '#DC2626' })
  );
  kavachLedMesh.rotation.x = Math.PI / 2 - 0.24;
  kavachLedMesh.position.set(1.13, 0.14, -0.6);
  cabGroup.add(kavachLedMesh);

  // ---- DESK INTERACTIVE CONTROLS: Traction Notch Lever (0-8), Reverser, Dual Horn, Clipboard & Brass A-9 / SA-9 ----
  // Slotted Traction/Reverser Quadrant Plate
  const quadPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.36), darkSteelMat);
  quadPlate.position.set(-0.18, 0.01, -0.24);
  cabGroup.add(quadPlate);

  // Animated Master Controller Throttle Lever (Notch 0..8)
  const throttleLever = new THREE.Group();
  throttleLever.position.set(-0.3, 0.03, -0.24);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), chromeSteelMat);
  tStem.position.y = 0.1;
  const tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.13, 10), rubberMat);
  tHandle.rotation.z = Math.PI / 2;
  tHandle.position.y = 0.21;
  throttleLever.add(tStem, tHandle);
  cabGroup.add(throttleLever);

  // Animated Reverser Handle (FWD / NEU / REV)
  const reverserLever = new THREE.Group();
  reverserLever.position.set(-0.05, 0.03, -0.24);
  const rStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8), chromeSteelMat);
  rStem.position.y = 0.08;
  const rHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), rubberMat);
  rHandle.rotation.z = Math.PI / 2;
  rHandle.position.y = 0.17;
  reverserLever.add(rStem, rHandle);
  cabGroup.add(reverserLever);

  // Dual Horn Toggle Switches on Lower Left Desk
  const hornPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.22), darkSteelMat);
  hornPlate.position.set(-0.62, 0.01, -0.22);
  cabGroup.add(hornPlate);
  for (const hx of [-0.68, -0.56]) {
    const hLever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.11, 8), rubberMat);
    hLever.position.set(hx, 0.07, -0.22);
    cabGroup.add(hLever);
  }

  // Timetable Clipboard on center-right desk (iconic authentic touch from Image 1!)
  const clipBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.016, 0.34),
    new THREE.MeshStandardMaterial({ color: '#78563A', roughness: 0.85 })
  );
  clipBoard.position.set(0.32, 0.012, -0.24);
  clipBoard.rotation.y = 0.12;
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.018, 0.29),
    new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.9 })
  );
  paper.position.set(0.32, 0.015, -0.24);
  paper.rotation.y = 0.12;
  cabGroup.add(clipBoard, paper);

  // Brass A-9 Train Brake Pedestal & Animated Handle (matching Reference Image 1!)
  const a9Base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.14, 14), brassMat);
  a9Base.position.set(0.76, 0.07, -0.24);
  cabGroup.add(a9Base);

  const brakeLever = new THREE.Group();
  brakeLever.position.set(0.76, 0.14, -0.24);
  const bArm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.18, 10), brassMat);
  bArm.rotation.z = -Math.PI / 2;
  bArm.position.x = 0.09;
  const bGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.11, 10), redGripMat);
  bGrip.rotation.z = -Math.PI / 2;
  bGrip.position.x = 0.18;
  brakeLever.add(bArm, bGrip);
  cabGroup.add(brakeLever);

  // Brass SA-9 Independent Loco Brake Pedestal & Animated Handle (matching Reference Image 1!)
  const sa9Base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.13, 14), brassMat);
  sa9Base.position.set(1.06, 0.065, -0.24);
  cabGroup.add(sa9Base);

  const locoBrakeLever = new THREE.Group();
  locoBrakeLever.position.set(1.06, 0.13, -0.24);
  const lbArm = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.16, 10), brassMat);
  lbArm.rotation.z = -Math.PI / 2;
  lbArm.position.x = 0.08;
  const lbGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.1, 10), redGripMat);
  lbGrip.rotation.z = -Math.PI / 2;
  lbGrip.position.x = 0.16;
  locoBrakeLever.add(lbArm, lbGrip);
  cabGroup.add(locoBrakeLever);

  // Dual Angled Windshield Wipers (mounted cleanly at windshield base)
  const makeWiper = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.45, -0.98);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.62, 0.02), rubberMat);
    arm.position.y = 0.31;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.46, 0.018), rubberMat);
    blade.position.set(0.028, 0.48, -0.01);
    pivot.add(arm, blade);
    cabGroup.add(pivot);
    return pivot;
  };
  const wiperLeft = makeWiper(-0.82);
  const wiperRight = makeWiper(0.54);

  return {
    cabGroup,
    speedNeedle,
    bpNeedle,
    fpNeedle,
    bcNeedle,
    mrNeedle,
    teNeedle,
    throttleLever,
    reverserLever,
    brakeLever,
    locoBrakeLever,
    wiperLeft,
    wiperRight,
    kavachLedMesh,
    centerDisplay,
    kavachDisplay,
  };
}

// Build composite 6-12 part procedural 3D Indian Railways Locomotive
export function buildLocomotiveMesh(
  loco: LocomotiveSpec,
  livery: LocoLivery,
  isSoftwareGl: boolean
): AnimatedLocoHandles {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const headlightMeshes: THREE.Mesh[] = [];

  const sidePbr = getLocoSideTextures(loco, livery, isSoftwareGl ? 1 : 4);
  const frontTex = getLocoFrontTexture(loco, livery, isSoftwareGl ? 1 : 4);
  const primaryMat = new THREE.MeshStandardMaterial({
    color: livery.primaryColor,
    roughness: 0.38,
    metalness: 0.32,
  });
  const frontFaceMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: frontTex,
    roughness: 0.4,
    metalness: 0.28,
  });
  const sideBodyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: sidePbr.map,
    bumpMap: sidePbr.bumpMap,
    bumpScale: 0.035,
    roughness: 0.42,
    metalness: 0.28,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: livery.roofColor,
    roughness: 0.65,
    metalness: 0.38,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: livery.stripeColor,
    roughness: 0.35,
    metalness: 0.3,
  });
  const underframeMat = new THREE.MeshStandardMaterial({
    color: livery.underframeColor,
    roughness: 0.72,
    metalness: 0.55,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: '#FEF08A',
    emissiveIntensity: 3.5,
    roughness: 0.1,
  });
  const markerRedMat = new THREE.MeshStandardMaterial({
    color: '#DC2626',
    emissive: '#EF4444',
    emissiveIntensity: 1.8,
  });

  const len = loco.lengthMeters;
  const halfLen = len / 2;

  // Grounding soft contact shadow beneath locomotive (y = 0.02 avoids Z-fighting)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, len + 2.5),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  const exteriorHullGroup = new THREE.Group();
  group.add(exteriorHullGroup);

  // Helper to assemble one loco carbody unit (WAG-12B calls this twice for twin articulated sections!)
  const assembleCarbodySection = (sectionLen: number, zCenter: number, isFrontSection: boolean) => {
    const sec = new THREE.Group();
    sec.position.z = zCenter;
    const hLen = sectionLen / 2;

    // 1. Heavy steel underframe & fuel/transformer tank
    const underframe = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.42, sectionLen - 0.5), underframeMat);
    underframe.position.y = 1.24;
    sec.add(underframe);

    const bellyTank = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.58, sectionLen * 0.36), darkSteelMat);
    bellyTank.position.y = 0.85;
    sec.add(bellyTank);

    // 2. Main Carbody Hull (distinct silhouettes by loco family!)
    const bodyMaterials = [
      sideBodyMat, // +X right side
      sideBodyMat, // -X left side
      roofMat,     // +Y top
      underframeMat,
      primaryMat,  // +Z back
      primaryMat,  // -Z front
    ];

    if (loco.bodyStyle === 'vandebharat') {
      // Aerodynamic Vande Bharat bullet train nose + flush coach body
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.55, sectionLen - 3.8), bodyMaterials);
      mainBody.position.set(0, 2.7, 1.4);
      sec.add(mainBody);

      // Tapered aerodynamic nose cone (sloped wedge + dark wrap-around cockpit visor)
      const noseGeo = new THREE.CylinderGeometry(0.92, 1.58, 3.6, 8);
      noseGeo.rotateX(-Math.PI / 2);
      noseGeo.scale(1.02, 0.78, 1);
      const nose = new THREE.Mesh(noseGeo, primaryMat);
      nose.position.set(0, 2.25, -hLen + 1.8);
      sec.add(nose);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.85, 1.5), glassMat);
      visor.position.set(0, 2.95, -hLen + 2.4);
      visor.rotation.x = 0.42;
      sec.add(visor);
    } else if (loco.bodyStyle === 'alco') {
      // Classic ALCO WDM-3A / WDG-3A stepped short-hood + high cab + long-hood silhouette
      const longHood = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, sectionLen * 0.58), bodyMaterials);
      longHood.position.set(0, 2.55, sectionLen * 0.12);
      sec.add(longHood);

      const cabBox = new THREE.Mesh(new THREE.BoxGeometry(3.04, 2.55, 2.8), primaryMat);
      cabBox.position.set(0, 2.7, -hLen + 3.4);
      sec.add(cabBox);

      const shortHood = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.55, 2.1), primaryMat);
      shortHood.position.set(0, 2.2, -hLen + 1.25);
      sec.add(shortHood);

      // Side walkways with handrails
      const walkway = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.1, sectionLen - 0.6), darkSteelMat);
      walkway.position.y = 1.48;
      sec.add(walkway);
    } else if (loco.bodyStyle === 'wdp4d' || loco.bodyStyle === 'wdg4g') {
      // Dual-cab EMD/GE wide-body diesel with flared radiator wing & roof exhaust stack
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.02, 2.52, sectionLen - 1.2), bodyMaterials);
      hull.position.set(0, 2.7, 0);
      sec.add(hull);

      // Flared radiator grill section
      const radiatorFlare = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.72, 5.2), roofMat);
      radiatorFlare.position.set(0, 3.65, 1.8);
      sec.add(radiatorFlare);

      // Twin exhaust silencers
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 10), darkSteelMat);
      exhaust.position.set(0, 4.18, -1.6);
      sec.add(exhaust);
    } else {
      // Iconic Indian Railways Electric Loco (WAP-7, WAP-5, WAP-4, WAG-9, WAG-12B, etc.)
      // Main carbody with PBR recessed cooling grille bump + raised 3D side vent louver frames
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(3.06, 2.54, sectionLen - 2.2), bodyMaterials);
      mainBody.position.set(0, 2.7, 0);
      mainBody.castShadow = true;
      mainBody.receiveShadow = true;
      sec.add(mainBody);

      // Recessed 3D Dark-Mesh Side Cooling Grille Frames along both flanks
      for (const sx of [-1.535, 1.535]) {
        for (let gi = -2; gi <= 2; gi++) {
          const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 1.22), darkSteelMat);
          grilleFrame.position.set(sx, 3.22, gi * 2.1);
          sec.add(grilleFrame);
        }
      }

      // Chamfered, Sloped Aerodynamic Front & Rear Cab Noses sculpted via ExtrudeGeometry!
      const frontNoseShell = new THREE.Mesh(sharedSlopedNoseGeo, primaryMat);
      frontNoseShell.position.set(0, 1.44, -hLen + 1.15);
      frontNoseShell.castShadow = true;
      sec.add(frontNoseShell);

      // Sloped front nose livery fascia (Tricolor Flag + IR Red Crest + WAP-7 30215) flush on chamfered front slope
      const frontFascia = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.46), frontFaceMat);
      frontFascia.position.set(0, 2.86, -hLen - 0.048);
      frontFascia.rotation.y = Math.PI;
      frontFascia.rotation.x = -0.208;
      sec.add(frontFascia);

      // Wrap-around accent livery bumper belt along sloped front nose peak (authentic WAP-7 red/WAG-9 yellow band)
      const frontBelt = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.22, 0.1), stripeMat);
      frontBelt.position.set(0, 2.15, -hLen - 0.145);
      sec.add(frontBelt);

      const rearNoseShell = new THREE.Mesh(sharedSlopedNoseGeo, primaryMat);
      rearNoseShell.position.set(0, 1.44, hLen - 1.15);
      rearNoseShell.rotation.y = Math.PI;
      rearNoseShell.castShadow = true;
      sec.add(rearNoseShell);

      const rearFascia = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.46), frontFaceMat);
      rearFascia.position.set(0, 2.86, hLen + 0.048);
      rearFascia.rotation.x = -0.208;
      sec.add(rearFascia);

      const rearBelt = new THREE.Mesh(new THREE.BoxGeometry(2.94, 0.22, 0.1), stripeMat);
      rearBelt.position.set(0, 2.15, hLen + 0.145);
      sec.add(rearBelt);

      // Twin roof-mounted air horns & rear cattle guard
      for (const hx of [-0.62, 0.62]) {
        const hornBell = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.04, 0.36, 8), chromeSteelMat);
        hornBell.rotation.x = Math.PI / 2;
        hornBell.position.set(hx, 4.18, -hLen + 0.72);
        sec.add(hornBell);
      }

      // Rear slatted steel cowcatcher
      const rearGuard = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.52, 0.38), darkSteelMat);
      rearGuard.position.set(0, 0.72, hLen + 0.14);
      sec.add(rearGuard);
    }

    // 3. Curved Roof Cladding, Dynamic Brake Resistor Grids & 25kV HV Ceramic Insulators + Busbars!
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, sectionLen - 2.2), roofMat);
    roofDeck.position.y = 4.06;
    roofDeck.castShadow = true;
    sec.add(roofDeck);

    for (let r = -1; r <= 1; r++) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 2.0), darkSteelMat);
      pod.position.set(0, 4.24, r * 3.1);
      sec.add(pod);
    }

    if (loco.propulsion === 'electric' || loco.propulsion === 'emu') {
      // Rooftop 25kV copper/steel HV busbar running lengthwise across porcelain insulators
      const busbar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.026, sectionLen - 6.8, 8),
        copperBusbarMat
      );
      busbar.rotation.x = Math.PI / 2;
      busbar.position.set(0.68, 4.46, 0);
      sec.add(busbar);
      for (let iz = -hLen + 4.2; iz <= hLen - 4.2; iz += 2.6) {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.28, 8), porcelainInsulatorMat);
        ins.position.set(0.68, 4.3, iz);
        sec.add(ins);
      }
    }

    // 4. Front Split Windshields with Reflective Glass, Protective Grilles & Exterior Wipers (flush on sloped cab nose!)
    if (isFrontSection && loco.bodyStyle !== 'vandebharat') {
      const wsGroup = new THREE.Group();
      wsGroup.position.set(0, 3.25, -hLen + 0.025);
      wsGroup.rotation.x = 0.208;
      sec.add(wsGroup);

      for (const wx of [-0.66, 0.66]) {
        const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.78, 0.06), rubberMat);
        wsFrame.position.set(wx, 0, 0);
        wsGroup.add(wsFrame);

        const ws = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.66, 0.08), glassMat);
        ws.position.set(wx, 0, -0.018);
        wsGroup.add(ws);

        // Protective steel stone-guard grille bars across windshield
        for (let gy = -0.2; gy <= 0.21; gy += 0.2) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.022, 0.022), darkSteelMat);
          bar.position.set(wx, gy, -0.068);
          wsGroup.add(bar);
        }

        // Exterior windshield wiper arm
        const extWiper = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.54, 0.024), rubberMat);
        extWiper.position.set(wx + 0.14, -0.04, -0.082);
        extWiper.rotation.z = -0.32;
        wsGroup.add(extWiper);
      }
    }

    // 5. Twin-Beam Indian Railways Headlights (with Chrome Bezels) + Marker Lights + Slatted Cattle Guard + Buffers + CBC Coupler & Hoses
    if (isFrontSection) {
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.36, 0.16), darkSteelMat);
      hlBox.position.set(0, 2.38, -hLen - 0.14);
      sec.add(hlBox);

      for (const hx of [-0.21, 0.21]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), headlightMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(hx, 2.38, -hLen - 0.21);
        sec.add(lamp);
        headlightMeshes.push(lamp);

        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.016, 6, 14), chromeSteelMat);
        bezel.position.set(hx, 2.38, -hLen - 0.245);
        sec.add(bezel);
      }

      // Red/White Marker Lights
      for (const mx of [-1.14, 1.14]) {
        const mLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), markerRedMat);
        mLamp.position.set(mx, 1.76, -hLen - 0.145);
        sec.add(mLamp);
      }

      // Authentic Dark Steel Slatted Cattle Guard (Cowcatcher)
      const cowcatcherTop = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.12, 0.52), darkSteelMat);
      cowcatcherTop.position.set(0, 0.96, -hLen - 0.18);
      const cowcatcherBot = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.1, 0.44), darkSteelMat);
      cowcatcherBot.position.set(0, 0.42, -hLen - 0.28);
      sec.add(cowcatcherTop, cowcatcherBot);
      for (let cx = -1.2; cx <= 1.21; cx += 0.24) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.06), darkSteelMat);
        slat.position.set(cx, 0.69, -hLen - 0.26);
        slat.rotation.x = 0.2;
        sec.add(slat);
      }

      // Twin Buffers + Detailed CBC Coupler Hook + Hanging BP/FP Air Brake Hoses
      for (const bx of [-0.98, 0.98]) {
        const buf = new THREE.Mesh(sharedBufferGeo, darkSteelMat);
        buf.position.set(bx, 1.18, -hLen - 0.26);
        sec.add(buf);
      }
      const cbc = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.56), darkSteelMat);
      cbc.position.set(0, 1.15, -hLen - 0.3);
      const cbcHook = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 12), forgedIronMat);
      cbcHook.position.set(0, 1.06, -hLen - 0.56);
      sec.add(cbc, cbcHook);
      for (const hx of [-0.42, 0.42]) {
        const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), rubberMat);
        hose.position.set(hx, 0.96, -hLen - 0.28);
        hose.rotation.z = hx > 0 ? -0.18 : 0.18;
        sec.add(hose);
      }
    }

    // 6. Open-Frame Bogies (Co-Co 3-axle or Bo-Bo 2-axle) with Flanged LatheGeometry Wheels & Brake Discs
    const axleCount: 2 | 3 = loco.wheelArrangement.includes('Co') ? 3 : 2;
    const bogieOffset = sectionLen * 0.29;
    const frontBogie = buildBogie(axleCount, wheels);
    frontBogie.position.z = -bogieOffset;
    const rearBogie = buildBogie(axleCount, wheels);
    rearBogie.position.z = bogieOffset;
    sec.add(frontBogie, rearBogie);

    exteriorHullGroup.add(sec);
  };

  if (loco.isArticulatedTwin) {
    // WAG-12B: Twin 16.8m permanently coupled Bo-Bo+Bo-Bo sections with flexible gangway
    assembleCarbodySection(16.8, -8.8, true);
    assembleCarbodySection(16.8, 8.8, false);
    const gangway = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.35, 1.1), rubberMat);
    gangway.position.set(0, 2.55, 0);
    exteriorHullGroup.add(gangway);
  } else {
    assembleCarbodySection(len, 0, true);
  }

  // Animated 25kV AC Pantographs for Electric Locos & EMUs
  let pantographUpperArm: THREE.Group | undefined;
  let pantographLowerArm: THREE.Group | undefined;
  let pantographPanHead: THREE.Mesh | undefined;
  let rearPantoUpper: THREE.Group | undefined;
  let rearPantoLower: THREE.Group | undefined;
  let rearPantoHead: THREE.Mesh | undefined;

  if (loco.propulsion === 'electric' || loco.propulsion === 'emu') {
    const pFront = buildPantograph();
    pFront.root.position.set(0, 4.2, -halfLen + 4.4);
    group.add(pFront.root);
    pantographLowerArm = pFront.lowerArm;
    pantographUpperArm = pFront.upperArm;
    pantographPanHead = pFront.panHead;

    const pRear = buildPantograph();
    pRear.root.position.set(0, 4.2, halfLen - 4.4);
    pRear.root.rotation.y = Math.PI;
    group.add(pRear.root);
    rearPantoLower = pRear.lowerArm;
    rearPantoUpper = pRear.upperArm;
    rearPantoHead = pRear.panHead;
  }

  // Amber Warning Flasher Beacon on cab roof
  const flasherMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.2, 10),
    new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#F59E0B',
      emissiveIntensity: 0.1,
      roughness: 0.25,
    })
  );
  flasherMesh.position.set(0, 4.3, -halfLen + 1.5);
  group.add(flasherMesh);

  // Twin Volumetric Headlight Beam Cones (originating from left & right circular headlamps)
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#FEF3C7',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const leftBeamGeo = new THREE.ConeGeometry(2.6, 44, 14, 1, true);
  leftBeamGeo.rotateX(-Math.PI / 2);
  leftBeamGeo.translate(-0.21, 0, -22);
  const rightBeamGeo = new THREE.ConeGeometry(2.6, 44, 14, 1, true);
  rightBeamGeo.rotateX(-Math.PI / 2);
  rightBeamGeo.translate(0.21, 0, -22);

  const headlightCone = new THREE.Mesh(leftBeamGeo, beamMat);
  const rightCone = new THREE.Mesh(rightBeamGeo, beamMat);
  headlightCone.add(rightCone);
  headlightCone.position.set(0, 2.38, -halfLen - 0.22);
  group.add(headlightCone);

  // Detailed 3D Loco Pilot Cab Interior for Camera 1
  const cab = buildCabInterior(loco, livery, -halfLen);
  group.add(cab.cabGroup);

  return {
    group,
    exteriorHullGroup,
    pantographUpperArm,
    pantographLowerArm,
    pantographPanHead,
    rearPantoUpper,
    rearPantoLower,
    rearPantoHead,
    wheels,
    headlightMeshes,
    headlightCone,
    flasherMesh,
    ...cab,
  };
}

// Build composite procedural 3D Passenger Coach or Freight Wagon
export function buildCoachMesh(
  coach: CoachSpec,
  index: number,
  isLast: boolean,
  isSoftwareGl: boolean,
  emuLivery?: LocoLivery
): AnimatedCoachHandles {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const len = coach.lengthMeters;
  const halfLen = len / 2;

  // Soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, len + 1.2),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.022;
  group.add(shadow);

  // Steel underframe
  const underframe = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.32, len - 0.4), darkSteelMat);
  underframe.position.y = 1.18;
  group.add(underframe);

  // Twin broad-gauge bogies
  const bOffset = Math.max(2.6, len * 0.33);
  const frontBogie = buildBogie(2, wheels);
  frontBogie.position.z = -bOffset;
  const rearBogie = buildBogie(2, wheels);
  rearBogie.position.z = bOffset;
  group.add(frontBogie, rearBogie);

  // Front & rear CBC Couplers
  const frontCoupler = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.65), darkSteelMat);
  frontCoupler.position.set(0, 1.1, -halfLen - 0.22);
  const rearCoupler = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.65), darkSteelMat);
  rearCoupler.position.set(0, 1.1, halfLen + 0.22);
  group.add(frontCoupler, rearCoupler);

  let bodyMaterial: THREE.MeshStandardMaterial | undefined;

  if (coach.isOpenWagon) {
    // BOXNHL Open Coal/Ore Gondola Wagon
    const wallMat = new THREE.MeshStandardMaterial({
      color: coach.primaryColor,
      roughness: 0.55,
      metalness: 0.45,
    });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.04, 1.85, len - 0.5), wallMat);
    hull.position.y = 2.25;
    group.add(hull);

    // Heaped coal/ore load on top
    const coalGeo = new THREE.CylinderGeometry(1.15, 1.4, len - 1.1, 6);
    coalGeo.rotateX(Math.PI / 2);
    coalGeo.scale(1, 0.38, 1);
    const coal = new THREE.Mesh(
      coalGeo,
      new THREE.MeshStandardMaterial({ color: '#18181B', roughness: 0.95, metalness: 0.08 })
    );
    coal.position.y = 3.22;
    group.add(coal);
  } else if (coach.isTanker) {
    // BTPN Cylindrical Petroleum Tanker
    const tankMat = new THREE.MeshStandardMaterial({
      color: coach.primaryColor,
      roughness: 0.35,
      metalness: 0.65,
    });
    const tankGeo = new THREE.CylinderGeometry(1.38, 1.38, len - 1.2, 16);
    tankGeo.rotateX(Math.PI / 2);
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.position.y = 2.68;
    group.add(tank);

    // Top loading dome & white safety band
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.38, 12), chromeSteelMat);
    dome.position.set(0, 4.12, 0);
    const hazardBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 0.45, 16),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.4 })
    );
    hazardBand.rotation.x = Math.PI / 2;
    hazardBand.position.y = 2.68;
    group.add(dome, hazardBand);
  } else if (coach.isDoubleStack) {
    // BLCS Double-Stack Intermodal Container Flatcar
    const colors = ['#DC2626', '#1D4ED8', '#0F766E', '#D97706', '#334155'];
    const c1Color = colors[index % colors.length];
    const c2Color = colors[(index + 2) % colors.length];
    const lowerC = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 2.35, len - 1.1),
      new THREE.MeshStandardMaterial({ color: c1Color, roughness: 0.62, metalness: 0.35 })
    );
    lowerC.position.y = 2.48;
    const upperC = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 2.35, len - 1.1),
      new THREE.MeshStandardMaterial({ color: c2Color, roughness: 0.62, metalness: 0.35 })
    );
    upperC.position.y = 4.86;
    group.add(lowerC, upperC);
  } else {
    // Passenger LHB / ICF / EMU / BCN / BVZI enclosed carbody
    const effectiveCoach: CoachSpec = emuLivery
      ? {
          ...coach,
          primaryColor: emuLivery.primaryColor,
          secondaryColor: emuLivery.secondaryColor,
          stripeColor: emuLivery.stripeColor,
          roofColor: emuLivery.roofColor,
          shortCode: emuLivery.shed,
        }
      : coach;

    const { map, bumpMap, roughnessMap, emissiveMap } = getCoachSideTextures(
      effectiveCoach,
      false,
      isSoftwareGl ? 1 : 4
    );
    bodyMaterial = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map,
      bumpMap,
      bumpScale: 0.038,
      roughnessMap,
      roughness: 1.0,
      metalness: 0.32,
      emissive: new THREE.Color('#FFDF9E'),
      emissiveMap,
      emissiveIntensity: 0.0, // boosted at dusk/night!
    });
    const endMat = new THREE.MeshStandardMaterial({
      color: effectiveCoach.primaryColor,
      roughness: 0.48,
      metalness: 0.28,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: effectiveCoach.roofColor,
      roughness: 0.62,
      metalness: 0.34,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 2.52, len - 0.55),
      [bodyMaterial, bodyMaterial, roofMat, darkSteelMat, endMat, endMat]
    );
    body.position.y = 2.62;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Curved roof crown + HVAC AC units
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.22, len - 0.8), roofMat);
    crown.position.y = 3.96;
    group.add(crown);

    if (coach.category === 'passenger') {
      // Roof HVAC pods
      for (const az of [-len * 0.26, len * 0.26]) {
        const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 2.4), darkSteelMat);
        acPod.position.set(0, 4.12, az);
        group.add(acPod);
      }
      // Detailed Underframe Battery Boxes, Air Tanks & Underslung HVAC Equipment (between FIAT bogies!)
      const batteryBox = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 2.6), forgedIronMat);
      batteryBox.position.set(0, 0.84, -1.8);
      const acEquipmentBox = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 2.8), darkSteelMat);
      acEquipmentBox.position.set(0, 0.86, 1.9);
      const airTank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.8, 10), darkSteelMat);
      airTank.rotation.x = Math.PI / 2;
      airTank.position.set(0.85, 0.84, 0.1);
      group.add(batteryBox, acEquipmentBox, airTank);

      // Ribbed Rubber Accordion Vestibule Gangway Bellows between coaches
      for (let gi = 0; gi < 3; gi++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(1.66, 2.28, 0.14), rubberMat);
        rib.position.set(0, 2.52, -halfLen - 0.18 + gi * 0.17);
        group.add(rib);
      }
    }
  }

  // Last Vehicle (LV) Yellow X-Mark & Flashing Red Tail Lamp on the final coach/wagon
  if (isLast) {
    const lvBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.06),
      new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.4 })
    );
    lvBoard.position.set(0, 2.35, halfLen - 0.22);
    const tailLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#EF4444', emissive: '#EF4444', emissiveIntensity: 3.0 })
    );
    tailLamp.position.set(0.85, 2.55, halfLen - 0.22);
    group.add(lvBoard, tailLamp);
  }

  return { group, wheels, bodyMaterial };
}
