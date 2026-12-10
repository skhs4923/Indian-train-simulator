import * as THREE from 'three';
import { CoachSpec, LocoLivery, LocomotiveSpec } from '../data/rollingStock';
import {
  getCabDialTexture,
  getCoachSideTextures,
  getContactShadowTexture,
  getKavachDmiTexture,
  getLocoSideTexture,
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
  // Detailed 3D Cab interior animated instruments (Camera 1)
  cabGroup: THREE.Group;
  speedNeedle: THREE.Object3D;
  bpNeedle: THREE.Object3D;
  teNeedle: THREE.Object3D;
  throttleLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  kavachLedMesh: THREE.Mesh;
}

export interface AnimatedCoachHandles {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  bodyMaterial?: THREE.MeshStandardMaterial;
}

// Shared reusable geometries to keep draw overhead and memory ultra-low
const sharedWheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.16, 14);
sharedWheelGeo.rotateZ(Math.PI / 2);
const sharedAxleGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.82, 8);
sharedAxleGeo.rotateZ(Math.PI / 2);
const sharedBufferGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.34, 10);
sharedBufferGeo.rotateX(Math.PI / 2);

const darkSteelMat = new THREE.MeshStandardMaterial({
  color: '#1E242D',
  roughness: 0.42,
  metalness: 0.78,
});

const chromeSteelMat = new THREE.MeshStandardMaterial({
  color: '#CBD5E1',
  roughness: 0.22,
  metalness: 0.9,
});

const glassMat = new THREE.MeshStandardMaterial({
  color: '#0D1726',
  roughness: 0.12,
  metalness: 0.35,
  transparent: true,
  opacity: 0.55,
});

const rubberMat = new THREE.MeshStandardMaterial({
  color: '#18181B',
  roughness: 0.9,
  metalness: 0.05,
});

function buildBogie(axleCount: 2 | 3, wheelsOut: THREE.Mesh[]): THREE.Group {
  const bogie = new THREE.Group();
  const frameLen = axleCount === 3 ? 4.2 : 2.9;

  // Heavy cast steel bogie side-frames + bolster
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.44, frameLen), darkSteelMat);
  frame.position.y = 0.62;
  bogie.add(frame);

  // Secondary helical coil spring dampers on sides
  const springGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.36, 8);
  for (const sx of [-1.05, 1.05]) {
    const sp = new THREE.Mesh(springGeo, chromeSteelMat);
    sp.position.set(sx, 0.88, 0);
    bogie.add(sp);
  }

  // Broad-gauge 1676mm wheelsets
  const zOffsets = axleCount === 3 ? [-1.55, 0, 1.55] : [-1.05, 1.05];
  for (const zOff of zOffsets) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 0.52, zOff);

    const axle = new THREE.Mesh(sharedAxleGeo, darkSteelMat);
    wheelGroup.add(axle);

    const leftWheel = new THREE.Mesh(sharedWheelGeo, chromeSteelMat);
    leftWheel.position.x = -0.86;
    wheelGroup.add(leftWheel);
    wheelsOut.push(leftWheel);

    const rightWheel = new THREE.Mesh(sharedWheelGeo, chromeSteelMat);
    rightWheel.position.x = 0.86;
    wheelGroup.add(rightWheel);
    wheelsOut.push(rightWheel);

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

  // Carbon contact collector bow (pan head)
  const panHead = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.07, 0.26), chromeSteelMat);
  panHead.position.set(0, 0.06, 1.72);
  upperArm.add(panHead);

  return { root, lowerArm, upperArm, panHead };
}

function buildCabInterior(loco: LocomotiveSpec, frontZ: number): {
  cabGroup: THREE.Group;
  speedNeedle: THREE.Object3D;
  bpNeedle: THREE.Object3D;
  teNeedle: THREE.Object3D;
  throttleLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  kavachLedMesh: THREE.Mesh;
} {
  const cabGroup = new THREE.Group();
  // Positioned right inside the front cab facing -Z (forward along track)
  cabGroup.position.set(0, 2.25, frontZ + 1.55);

  const deskMat = new THREE.MeshStandardMaterial({
    color: '#1A2029',
    roughness: 0.65,
    metalness: 0.35,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: '#0E131A',
    roughness: 0.45,
    metalness: 0.45,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#28323F',
    roughness: 0.78,
    metalness: 0.15,
  });

  // Main angled loco pilot control desk
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.68, 0.88), deskMat);
  desk.position.set(0, -0.35, -0.45);
  cabGroup.add(desk);

  const upperDash = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.36, 0.56), panelMat);
  upperDash.position.set(0, 0.08, -0.62);
  upperDash.rotation.x = 0.42;
  cabGroup.add(upperDash);

  // Cab left, right & center windshield mullions (framing the panoramic outside track view cleanly)
  const pillarGeo = new THREE.BoxGeometry(0.11, 1.48, 0.14);
  const leftPillar = new THREE.Mesh(pillarGeo, wallMat);
  leftPillar.position.set(-1.38, 0.84, -0.84);
  const rightPillar = new THREE.Mesh(pillarGeo, wallMat);
  rightPillar.position.set(1.38, 0.84, -0.84);
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.44, 0.1), wallMat);
  centerMullion.position.set(0, 0.84, -0.86);
  const roofHeader = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.24, 1.6), wallMat);
  roofHeader.position.set(0, 1.56, -0.2);
  // Subtle forward nose apron visible just below the lower windshield sill
  const noseApron = new THREE.Mesh(
    new THREE.BoxGeometry(2.72, 0.14, 0.72),
    new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.72, metalness: 0.3 })
  );
  noseApron.position.set(0, 0.08, -1.16);
  // Subtle transparent windshield tint pane (never obscures tracks/signals)
  const windshieldPane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 1.32),
    new THREE.MeshBasicMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
    })
  );
  windshieldPane.position.set(0, 0.84, -0.86);
  cabGroup.add(leftPillar, rightPillar, centerMullion, roofHeader, noseApron, windshieldPane);

  // Build 3 working illuminated gauges (Speedometer, BP/FP Pressure, Tractive Effort kN)
  const makeGauge = (
    x: number,
    title: string,
    unit: string,
    maxVal: number,
    step: number,
    accent: string
  ) => {
    const holder = new THREE.Group();
    holder.position.set(x, 0.22, -0.52);
    holder.rotation.x = -0.28;

    const dialTex = getCabDialTexture(title, unit, maxVal, step, accent);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.135, 24),
      new THREE.MeshBasicMaterial({ map: dialTex })
    );
    holder.add(face);

    const needlePivot = new THREE.Group();
    needlePivot.position.z = 0.008;
    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.102, 0.006),
      new THREE.MeshBasicMaterial({ color: accent })
    );
    needle.position.y = 0.042;
    needlePivot.add(needle);
    holder.add(needlePivot);
    cabGroup.add(holder);
    return needlePivot;
  };

  const speedNeedle = makeGauge(0.45, 'SPEED', 'KM/H', Math.max(120, loco.maxSpeedKmh), 20, '#F59E0B');
  const bpNeedle = makeGauge(0.8, 'BP AIR', 'KG/CM²', 6, 1, '#38BDF8');
  const teNeedle = makeGauge(0.1, 'TRACTION', 'kN', Math.max(400, loco.maxTractiveEffortKn), 100, '#10B981');

  // Authentic Glowing Kavach ATP DMI Display Screen on left-center console
  const kavachBezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.06), darkSteelMat);
  kavachBezel.position.set(-0.36, 0.25, -0.56);
  kavachBezel.rotation.x = -0.24;
  cabGroup.add(kavachBezel);

  const kavachScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.26),
    new THREE.MeshBasicMaterial({ map: getKavachDmiTexture() })
  );
  kavachScreen.position.set(-0.36, 0.25, -0.528);
  kavachScreen.rotation.x = -0.24;
  cabGroup.add(kavachScreen);

  const kavachLedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.06, 0.06),
    new THREE.MeshBasicMaterial({ color: '#10B981' })
  );
  kavachLedMesh.position.set(-0.19, 0.35, -0.524);
  kavachLedMesh.rotation.x = -0.24;
  cabGroup.add(kavachLedMesh);

  // Animated Master Controller Throttle Lever (left hand)
  const throttleLever = new THREE.Group();
  throttleLever.position.set(0.22, -0.02, -0.18);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 8), chromeSteelMat);
  tStem.position.y = 0.11;
  const tHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: '#C81E1E', roughness: 0.4, metalness: 0.2 })
  );
  tHandle.rotation.z = Math.PI / 2;
  tHandle.position.y = 0.23;
  throttleLever.add(tStem, tHandle);
  cabGroup.add(throttleLever);

  // Animated A9 Train Brake Lever (right hand)
  const brakeLever = new THREE.Group();
  brakeLever.position.set(0.95, -0.02, -0.18);
  const bStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), chromeSteelMat);
  bStem.position.y = 0.1;
  const bHandle = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.35, metalness: 0.25 })
  );
  bHandle.position.y = 0.22;
  brakeLever.add(bStem, bHandle);
  cabGroup.add(brakeLever);

  // Animated Twin Windshield Wipers (mounted at windshield base)
  const makeWiper = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.34, -0.88);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.56, 0.02), rubberMat);
    arm.position.y = 0.28;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.42, 0.018), rubberMat);
    blade.position.set(0.03, 0.44, -0.01);
    pivot.add(arm, blade);
    cabGroup.add(pivot);
    return pivot;
  };
  const wiperLeft = makeWiper(-0.62);
  const wiperRight = makeWiper(0.62);

  return {
    cabGroup,
    speedNeedle,
    bpNeedle,
    teNeedle,
    throttleLever,
    brakeLever,
    wiperLeft,
    wiperRight,
    kavachLedMesh,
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

  const sideTex = getLocoSideTexture(loco, livery, isSoftwareGl ? 1 : 4);
  const primaryMat = new THREE.MeshStandardMaterial({
    color: livery.primaryColor,
    roughness: 0.42,
    metalness: 0.28,
  });
  const sideBodyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: sideTex,
    roughness: 0.44,
    metalness: 0.25,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: livery.roofColor,
    roughness: 0.68,
    metalness: 0.35,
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
      // Iconic Indian Railways Electric Box-Cab (WAP-7, WAP-5, WAP-4, WAG-9, WAG-12B, WAG-7, WAM-4, EMU)
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(3.06, 2.55, sectionLen - 1.5), bodyMaterials);
      mainBody.position.set(0, 2.7, 0);
      sec.add(mainBody);

      // Chiseled angled cab noses on front & rear
      const noseSlope = loco.bodyStyle === 'wap5' ? 0.28 : 0.16;
      const frontCab = new THREE.Mesh(new THREE.BoxGeometry(3.02, 2.42, 0.95), primaryMat);
      frontCab.position.set(0, 2.66, -hLen + 0.56);
      frontCab.rotation.x = noseSlope;
      sec.add(frontCab);

      const rearCab = new THREE.Mesh(new THREE.BoxGeometry(3.02, 2.42, 0.95), primaryMat);
      rearCab.position.set(0, 2.66, hLen - 0.56);
      rearCab.rotation.x = -noseSlope;
      sec.add(rearCab);

      // Front & rear bold accent racing band wrap
      const frontBand = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.34, 0.2), stripeMat);
      frontBand.position.set(0, 2.15, -hLen + 0.12);
      sec.add(frontBand);
    }

    // 3. Curved Roof Cladding & Dynamic Brake Resistor Grids / AC Pods
    const roofDeck = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, sectionLen - 2.0), roofMat);
    roofDeck.position.y = 4.06;
    sec.add(roofDeck);

    for (let r = -1; r <= 1; r++) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.22, 2.1), darkSteelMat);
      pod.position.set(0, 4.24, r * 3.1);
      sec.add(pod);
    }

    // 4. Front Split Windshields (transparent so Cab Cam 1 sees cleanly forward!)
    if (isFrontSection && loco.bodyStyle !== 'vandebharat') {
      for (const wx of [-0.66, 0.66]) {
        const ws = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.78, 0.08), glassMat);
        ws.position.set(wx, 3.22, -hLen + 0.15);
        ws.rotation.x = 0.16;
        sec.add(ws);
      }
    }

    // 5. Twin-Beam Indian Railways Headlights + Marker Lights + Cowcatcher + Buffers + CBC Coupler
    if (isFrontSection) {
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.18), darkSteelMat);
      hlBox.position.set(0, 2.55, -hLen + 0.02);
      sec.add(hlBox);

      for (const hx of [-0.24, 0.24]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), headlightMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(hx, 2.55, -hLen - 0.07);
        sec.add(lamp);
        headlightMeshes.push(lamp);
      }

      // Red/White Marker Lights
      for (const mx of [-1.18, 1.18]) {
        const mLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), markerRedMat);
        mLamp.position.set(mx, 1.72, -hLen + 0.02);
        sec.add(mLamp);
      }

      // Iconic Yellow/Black Striped Cattle Guard (Cowcatcher)
      const cowcatcher = new THREE.Mesh(
        new THREE.BoxGeometry(2.75, 0.62, 0.52),
        new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.55, metalness: 0.45 })
      );
      cowcatcher.position.set(0, 0.68, -hLen - 0.14);
      cowcatcher.rotation.x = 0.25;
      sec.add(cowcatcher);

      // Twin Buffers + Center Buffer Coupler (CBC)
      for (const bx of [-0.98, 0.98]) {
        const buf = new THREE.Mesh(sharedBufferGeo, darkSteelMat);
        buf.position.set(bx, 1.15, -hLen - 0.22);
        sec.add(buf);
      }
      const cbc = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.55), darkSteelMat);
      cbc.position.set(0, 1.12, -hLen - 0.28);
      sec.add(cbc);
    }

    // 6. Bogies (Co-Co 3-axle or Bo-Bo 2-axle)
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

  // Volumetric Twin-Beam Headlight Cone (visible at dusk/night & fog)
  const coneGeo = new THREE.ConeGeometry(4.2, 46, 16, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, -23);
  const headlightCone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: '#FEF3C7',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  headlightCone.position.set(0, 2.4, -halfLen - 0.1);
  group.add(headlightCone);

  // Detailed 3D Loco Pilot Cab Interior for Camera 1
  const cab = buildCabInterior(loco, -halfLen);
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

    const { map, emissiveMap } = getCoachSideTextures(effectiveCoach, false, isSoftwareGl ? 1 : 4);
    bodyMaterial = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map,
      emissive: new THREE.Color('#FFDF9E'),
      emissiveMap,
      emissiveIntensity: 0.0, // boosted at dusk/night!
      roughness: 0.42,
      metalness: 0.25,
    });
    const endMat = new THREE.MeshStandardMaterial({
      color: effectiveCoach.primaryColor,
      roughness: 0.5,
      metalness: 0.25,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: effectiveCoach.roofColor,
      roughness: 0.65,
      metalness: 0.3,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 2.52, len - 0.55),
      [bodyMaterial, bodyMaterial, roofMat, darkSteelMat, endMat, endMat]
    );
    body.position.y = 2.62;
    group.add(body);

    // Curved roof crown + HVAC AC units
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.22, len - 0.8), roofMat);
    crown.position.y = 3.96;
    group.add(crown);

    if (coach.category === 'passenger') {
      for (const az of [-len * 0.26, len * 0.26]) {
        const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 2.4), darkSteelMat);
        acPod.position.set(0, 4.12, az);
        group.add(acPod);
      }
      // Vestibule accordion gangway bellows connecting coaches
      const frontGangway = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.25, 0.55), rubberMat);
      frontGangway.position.set(0, 2.52, -halfLen - 0.05);
      group.add(frontGangway);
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
