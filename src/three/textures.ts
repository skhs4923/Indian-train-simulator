import * as THREE from 'three';
import { CoachSpec, LocoLivery, LocomotiveSpec } from '../data/rollingStock';
import { StationInfo } from '../data/stations';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

// Crushed granite Indian broad-gauge ballast + bump map
// High-Detail Crushed Granite Ballast PBR Suite (Color + Bump + Roughness)
export function getBallastTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const key = 'ballast_pbr_v2';
  if (
    textureCache.has(`${key}_c`) &&
    textureCache.has(`${key}_b`) &&
    textureCache.has(`${key}_r`)
  ) {
    return {
      map: textureCache.get(`${key}_c`)!,
      bumpMap: textureCache.get(`${key}_b`)!,
      roughnessMap: textureCache.get(`${key}_r`)!,
    };
  }
  const [c, ctx] = makeCanvas(512, 512);
  const [b, btx] = makeCanvas(512, 512);
  const [r, rtx] = makeCanvas(512, 512);

  // Dark soil & shadow bed underneath granite ballast stones
  ctx.fillStyle = '#3B3530';
  ctx.fillRect(0, 0, 512, 512);
  btx.fillStyle = '#383838';
  btx.fillRect(0, 0, 512, 512);
  rtx.fillStyle = '#E8E8E8';
  rtx.fillRect(0, 0, 512, 512);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Multi-layered angular crushed granite gravel chips
  for (let i = 0; i < 6200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 2.0 + rand() * 5.6;
    const shade = Math.floor(68 + rand() * 88);
    const warm = Math.floor(rand() * 20);
    const blue = Math.floor(rand() * 10);
    ctx.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.55)},${shade - 4 + blue})`;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.moveTo(-rad, -rad * 0.5);
    ctx.lineTo(rad * 0.4, -rad * 0.85);
    ctx.lineTo(rad, rad * 0.2);
    ctx.lineTo(-rad * 0.2, rad * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // High-relief stone facet height in bump map
    const bShade = Math.floor(110 + rand() * 145);
    btx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    btx.fillRect(x - rad * 0.55, y - rad * 0.55, rad * 1.1, rad * 1.1);

    // Quartz/granite specular micro-variation in roughness map
    const rShade = Math.floor(185 + rand() * 68);
    rtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    rtx.fillRect(x - rad * 0.5, y - rad * 0.5, rad, rad);
  }

  // Authentic rust/grease track centerline tinting
  const centerWash = ctx.createLinearGradient(0, 0, 512, 0);
  centerWash.addColorStop(0, 'rgba(65,55,44,0.22)');
  centerWash.addColorStop(0.5, 'rgba(72,48,34,0.28)');
  centerWash.addColorStop(1, 'rgba(65,55,44,0.22)');
  ctx.fillStyle = centerWash;
  ctx.fillRect(0, 0, 512, 512);

  const map = finalizeColorTexture(c, 2, 4, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 2, 4);
  const roughnessMap = finalizeDataTexture(r, 2, 4);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  textureCache.set(`${key}_r`, roughnessMap);
  return { map, bumpMap, roughnessMap };
}

// Multi-Tone Indian Countryside Terrain PBR Suite (Grass, Laterite Soil, Dry Scrub + Bump)
export function getTerrainTextures(
  terrain: string,
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `terrain_pbr_${terrain}`;
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_b`)) {
    return { map: textureCache.get(`${key}_c`)!, bumpMap: textureCache.get(`${key}_b`)! };
  }
  const [c, ctx] = makeCanvas(512, 512);
  const [b, btx] = makeCanvas(512, 512);

  const baseColor =
    terrain === 'desert'
      ? '#C3A272'
      : terrain === 'ghat' || terrain === 'coastal'
        ? '#3E5E33'
        : terrain === 'urban'
          ? '#6B6D5F'
          : '#5C6F3D';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);
  btx.fillStyle = '#7E7E7E';
  btx.fillRect(0, 0, 512, 512);

  let seed = terrain.length * 997 + 131;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Large organic agricultural field & soil tone patches
  for (let i = 0; i < 220; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rx = 18 + rand() * 68;
    const ry = 14 + rand() * 56;
    if (terrain === 'desert') {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(176,134,88,0.28)' : 'rgba(218,192,148,0.24)';
    } else if (terrain === 'ghat' || terrain === 'coastal') {
      ctx.fillStyle = rand() > 0.42 ? 'rgba(42,80,32,0.34)' : 'rgba(136,82,52,0.26)';
    } else {
      const pick = rand();
      ctx.fillStyle =
        pick < 0.36
          ? 'rgba(72,102,44,0.34)'
          : pick < 0.68
            ? 'rgba(138,116,74,0.32)'
            : 'rgba(104,118,54,0.28)';
    }
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine grass tufts, pebble grain & furrow micro-relief
  for (let i = 0; i < 3600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1.5 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(38,54,26,0.28)' : 'rgba(176,154,104,0.24)';
    ctx.fillRect(x, y, sz, sz * 1.4);

    const bs = Math.floor(85 + rand() * 125);
    btx.fillStyle = `rgb(${bs},${bs},${bs})`;
    btx.fillRect(x, y, sz, sz);
  }

  const map = finalizeColorTexture(c, 36, 36, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 36, 36);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  return { map, bumpMap };
}

export function getTerrainTexture(terrain: string, maxAnisotropy = 4): THREE.CanvasTexture {
  return getTerrainTextures(terrain, maxAnisotropy).map;
}

// Photorealistic Weathered Concrete Platform Floor PBR Suite (Slabs + Bumpy Yellow Tactile Warning Strip + Wet/Worn Sheen)
export function getPlatformTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const key = 'platform_pbr_v2';
  if (
    textureCache.has(`${key}_c`) &&
    textureCache.has(`${key}_b`) &&
    textureCache.has(`${key}_r`)
  ) {
    return {
      map: textureCache.get(`${key}_c`)!,
      bumpMap: textureCache.get(`${key}_b`)!,
      roughnessMap: textureCache.get(`${key}_r`)!,
    };
  }
  const [c, ctx] = makeCanvas(512, 512);
  const [b, btx] = makeCanvas(512, 512);
  const [r, rtx] = makeCanvas(512, 512);

  // Base granite-speckled precast concrete slab tone
  ctx.fillStyle = '#929492';
  ctx.fillRect(0, 0, 512, 512);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 512, 512);
  rtx.fillStyle = '#B8B8B8';
  rtx.fillRect(0, 0, 512, 512);

  let seed = 8831;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Concrete aggregate speckle & foot-traffic polishing patches
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 3.2;
    const v = Math.floor(116 + rand() * 54);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
    ctx.fillRect(x, y, sz, sz);
    const bv = Math.floor(105 + rand() * 48);
    btx.fillStyle = `rgb(${bv},${bv},${bv})`;
    btx.fillRect(x, y, sz, sz);
  }

  // Polished foot-traffic path down center (lower roughness -> subtle sky reflection!)
  const wornPath = rtx.createLinearGradient(0, 0, 512, 0);
  wornPath.addColorStop(0, 'rgba(190,190,190,0.8)');
  wornPath.addColorStop(0.5, 'rgba(95,95,95,0.65)');
  wornPath.addColorStop(1, 'rgba(190,190,190,0.8)');
  rtx.fillStyle = wornPath;
  rtx.fillRect(0, 0, 512, 512);

  // Recessed concrete slab expansion joints (dark lines in color & recessed dark trenches in bump)
  ctx.strokeStyle = 'rgba(42,46,50,0.52)';
  ctx.lineWidth = 3;
  btx.strokeStyle = '#242424';
  btx.lineWidth = 4;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    btx.beginPath();
    btx.moveTo(0, y);
    btx.lineTo(512, y);
    btx.stroke();
  }
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
    btx.beginPath();
    btx.moveTo(x, 0);
    btx.lineTo(x, 512);
    btx.stroke();
  }

  // White platform coping line + Bumpy Yellow Tactile Warning Blister Tiles along BOTH track edges!
  const drawTactileBand = (edgeX: number, yellowX: number) => {
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(edgeX, 0, 12, 512);

    ctx.fillStyle = '#EAB308';
    ctx.fillRect(yellowX, 0, 38, 512);
    ctx.strokeStyle = 'rgba(120,76,8,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(yellowX, 0, 38, 512);

    // Raised tactile blister dots in BOTH albedo and high-contrast bump map!
    for (let ty = 6; ty < 512; ty += 12) {
      for (let tx = yellowX + 6; tx < yellowX + 36; tx += 10) {
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(tx, ty, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(146,64,14,0.35)';
        ctx.beginPath();
        ctx.arc(tx + 1, ty + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();

        btx.fillStyle = '#FFFFFF';
        btx.beginPath();
        btx.arc(tx, ty, 3.2, 0, Math.PI * 2);
        btx.fill();
      }
    }
  };

  drawTactileBand(0, 18);
  drawTactileBand(500, 456);

  const map = finalizeColorTexture(c, 1, 22, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 1, 22);
  const roughnessMap = finalizeDataTexture(r, 1, 22);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  textureCache.set(`${key}_r`, roughnessMap);
  return { map, bumpMap, roughnessMap };
}

export function getPlatformTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  return getPlatformTextures(maxAnisotropy).map;
}

// Authentic yellow Indian Railways station nameboard matching Reference Image 3
// (Hindi top, English + Regional center, MSL elevation footer)
export function getStationNameboardTexture(station: StationInfo, maxAnisotropy = 4): THREE.CanvasTexture {
  const key = `stboard_v2_${station.code}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(1024, 420);

  // Authentic weathered Indian Railways warm mustard-yellow background
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0, 0, 1024, 420);
  // Subtle weathering gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 420);
  grad.addColorStop(0, 'rgba(0,0,0,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 420);

  // Crisp black outer frame border
  ctx.strokeStyle = '#18181B';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 400);

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Hindi Name (Large Bold Top)
  ctx.font = '800 84px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(station.hindiName, 512, 104, 940);

  // English + Regional Script Center
  const hasDistinctRegional = Boolean(station.regionalName && station.regionalName !== station.hindiName);
  const centerLine = hasDistinctRegional
    ? `${station.name.toUpperCase()}   ${station.regionalName}`
    : station.name.toUpperCase();
  ctx.font = '800 66px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(centerLine, 512, 224, 940);

  // Subtle divider line above MSL
  ctx.fillStyle = 'rgba(17,24,39,0.28)';
  ctx.fillRect(48, 294, 928, 3);

  // Elevation above Mean Sea Level (Hindi + English, matching Reference Image 3)
  ctx.fillStyle = '#111827';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `समुद्र तल से ऊंचाई: ${Math.round(station.elevationM)} मी. / ELEV. ${Math.round(station.elevationM)} M. (MSL)`,
    512,
    350,
    940
  );

  const tex = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

// Digital LED Coach Position Board on Indian platforms
export function getCoachPositionLedTexture(coachLabel: string, trainNo: string): THREE.CanvasTexture {
  const key = `led_${coachLabel}_${trainNo}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 96);

  ctx.fillStyle = '#090C10';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 92);

  ctx.fillStyle = '#EF4444';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(trainNo, 128, 28);

  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 42px "JetBrains Mono", monospace';
  ctx.fillText(coachLabel, 128, 72);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Locomotive side livery, recessed dark-mesh cooling grilles, panel seams & road number (Color + Bump)
export function getLocoSideTextures(
  loco: LocomotiveSpec,
  livery: LocoLivery,
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const key = `loco_side_pbr_${loco.id}_${livery.id}`;
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_b`)) {
    return { map: textureCache.get(`${key}_c`)!, bumpMap: textureCache.get(`${key}_b`)! };
  }
  const [c, ctx] = makeCanvas(1024, 256);
  const [b, btx] = makeCanvas(1024, 256);

  ctx.fillStyle = livery.primaryColor;
  ctx.fillRect(0, 0, 1024, 256);
  btx.fillStyle = '#888888';
  btx.fillRect(0, 0, 1024, 256);

  // Subtle vertical weathered body shading & panel seam joints
  const grime = ctx.createLinearGradient(0, 0, 0, 256);
  grime.addColorStop(0, 'rgba(15,23,42,0.14)');
  grime.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  grime.addColorStop(1, 'rgba(15,23,42,0.22)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = livery.secondaryColor;
  ctx.fillRect(0, 0, 1024, 44);
  ctx.fillRect(0, 214, 1024, 42);

  // Iconic Indian Railways horizontal racing stripe
  ctx.fillStyle = livery.stripeColor;
  ctx.fillRect(0, 128, 1024, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 124, 1024, 4);
  ctx.fillRect(0, 162, 1024, 4);

  // Vertical carbody panel seams & rivets in bump map
  ctx.strokeStyle = 'rgba(15,23,42,0.22)';
  ctx.lineWidth = 2;
  btx.strokeStyle = '#383838';
  btx.lineWidth = 3;
  for (let px = 156; px < 880; px += 104) {
    ctx.beginPath();
    ctx.moveTo(px, 12);
    ctx.lineTo(px, 240);
    ctx.stroke();
    btx.beginPath();
    btx.moveTo(px, 12);
    btx.lineTo(px, 240);
    btx.stroke();
  }

  // Recessed dark-mesh side cooling grilles (deep contrast slats in both albedo & bump map!)
  for (let i = 0; i < 6; i++) {
    const lx = 204 + i * 102;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(lx, 46, 74, 62);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    ctx.strokeRect(lx, 46, 74, 62);

    btx.fillStyle = '#181818';
    btx.fillRect(lx, 46, 74, 62);

    for (let s = 0; s < 8; s++) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(lx + 4, 51 + s * 7, 66, 2.5);
      btx.fillStyle = '#D4D4D4';
      btx.fillRect(lx + 4, 51 + s * 7, 66, 2.5);
    }
  }

  // Cab side windows + crew doors with metallic grab rails
  for (const wx of [34, 902]) {
    ctx.fillStyle = '#0B1320';
    ctx.fillRect(wx, 44, 88, 64);
    ctx.fillStyle = 'rgba(186,230,253,0.16)';
    ctx.fillRect(wx + 6, 48, 28, 56);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 4;
    ctx.strokeRect(wx, 44, 88, 64);
    btx.fillStyle = '#222222';
    btx.fillRect(wx, 44, 88, 64);
  }

  // Indian Railways Class, Road Number & Shed Stencil
  const roadNumber = loco.id === 'wap7' ? '30215' : `${livery.numberPrefix}72`;
  const isLight = livery.primaryColor.toLowerCase().startsWith('#e') || livery.primaryColor.toLowerCase().startsWith('#f');
  ctx.fillStyle = isLight ? '#111827' : '#F8FAFC';
  ctx.font = '800 32px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`INDIAN RAILWAYS  ·  ${loco.classCode}  ·  ${roadNumber}  (${livery.shed})`, 512, 196);

  const map = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 1, 1);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  return { map, bumpMap };
}

export function getLocoSideTexture(
  loco: LocomotiveSpec,
  livery: LocoLivery,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  return getLocoSideTextures(loco, livery, maxAnisotropy).map;
}

// Passenger LHB / ICF Coach Side PBR Suite (Corrugated Side Ribs Bump + Recessed Tinted Silver-Framed Windows + Roughness + Night Emissive)
export function getCoachSideTextures(
  coach: CoachSpec,
  nightGlow = false,
  maxAnisotropy = 4
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const key = `coach_pbr_v2_${coach.id}`;
  if (
    textureCache.has(`${key}_c`) &&
    textureCache.has(`${key}_b`) &&
    textureCache.has(`${key}_r`) &&
    textureCache.has(`${key}_e`)
  ) {
    return {
      map: textureCache.get(`${key}_c`)!,
      bumpMap: textureCache.get(`${key}_b`)!,
      roughnessMap: textureCache.get(`${key}_r`)!,
      emissiveMap: textureCache.get(`${key}_e`)!,
    };
  }

  const [c, ctx] = makeCanvas(1024, 256);
  const [b, btx] = makeCanvas(1024, 256);
  const [r, rtx] = makeCanvas(1024, 256);
  const [e, etx] = makeCanvas(1024, 256);

  ctx.fillStyle = coach.primaryColor;
  ctx.fillRect(0, 0, 1024, 256);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 1024, 256);
  // Satin painted steel body roughness (~0.45 -> 115)
  rtx.fillStyle = '#7A7A7A';
  rtx.fillRect(0, 0, 1024, 256);
  etx.fillStyle = '#000000';
  etx.fillRect(0, 0, 1024, 256);

  // Secondary lower/upper livery band
  ctx.fillStyle = coach.secondaryColor;
  ctx.fillRect(0, 148, 1024, 72);
  ctx.fillStyle = coach.stripeColor;
  ctx.fillRect(0, 138, 1024, 12);
  ctx.fillRect(0, 38, 1024, 10);

  // Authentic Horizontal Stainless-Steel LHB Side Wall Corrugation Ribs (both color shadow + bump map!)
  for (let ry = 152; ry <= 216; ry += 8) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(72, ry, 880, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(72, ry + 3, 880, 2);

    btx.fillStyle = '#E8E8E8';
    btx.fillRect(72, ry, 880, 3);
    btx.fillStyle = '#303030';
    btx.fillRect(72, ry + 3, 880, 3);
  }
  for (let ry = 10; ry <= 34; ry += 8) {
    btx.fillStyle = '#DCDCDC';
    btx.fillRect(72, ry, 880, 3);
    btx.fillStyle = '#383838';
    btx.fillRect(72, ry + 3, 880, 3);
  }

  // Vestibule passenger doors on both ends with recessed steel frames
  for (const dx of [22, 956]) {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(dx, 44, 46, 182);
    ctx.fillStyle = '#0B1320';
    ctx.fillRect(dx + 9, 58, 28, 52);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 3;
    ctx.strokeRect(dx, 44, 46, 182);
    btx.fillStyle = '#242424';
    btx.fillRect(dx, 44, 46, 182);
    rtx.fillStyle = '#242424';
    rtx.fillRect(dx + 9, 58, 28, 52);
  }

  if (coach.hasWindows) {
    // 10 Deep Recessed Tinted Glass Windows with Brushed Silver Aluminum Frames & Low-Roughness Reflection!
    for (let i = 0; i < 10; i++) {
      const wx = 98 + i * 83;
      // Outer recessed shadow lip
      ctx.fillStyle = '#090D14';
      ctx.fillRect(wx - 3, 56, 70, 68);
      // Brushed silver aluminum frame
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(wx, 59, 64, 62);
      // Tinted reflective interior glass pane
      ctx.fillStyle = nightGlow ? '#FDE68A' : '#0B1626';
      ctx.fillRect(wx + 4, 63, 56, 54);
      // Subtle diagonal sky sheen on glass
      const glassGrad = ctx.createLinearGradient(wx + 4, 63, wx + 60, 117);
      glassGrad.addColorStop(0, 'rgba(186,230,253,0.22)');
      glassGrad.addColorStop(0.45, 'rgba(186,230,253,0.04)');
      glassGrad.addColorStop(1, 'rgba(148,163,184,0.14)');
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx + 4, 63, 56, 54);

      // Deep recessed pane in bump map + glossy glass (roughness ~0.08 -> #161616) in roughness map!
      btx.fillStyle = '#F0F0F0';
      btx.fillRect(wx, 59, 64, 62);
      btx.fillStyle = '#121212';
      btx.fillRect(wx + 4, 63, 56, 54);

      rtx.fillStyle = '#141414';
      rtx.fillRect(wx + 4, 63, 56, 54);

      // Emissive warm cabin light mask for dusk/night
      etx.fillStyle = '#FFDF9E';
      etx.fillRect(wx + 4, 63, 56, 54);
    }
  } else {
    // EOG / Freight vertical structural ribs & louvers
    for (let x = 80; x < 940; x += 26) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x, 36, 8, 180);
      btx.fillStyle = '#D8D8D8';
      btx.fillRect(x, 36, 8, 180);
    }
  }

  // Subtle lower underframe dust weathering
  const dust = ctx.createLinearGradient(0, 210, 0, 256);
  dust.addColorStop(0, 'rgba(54,42,32,0)');
  dust.addColorStop(1, 'rgba(54,42,32,0.34)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 210, 1024, 46);

  // Indian Railways stencil
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`INDIAN RAILWAYS   ·   ${coach.shortCode}`, 512, 240);

  const map = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 1, 1);
  const roughnessMap = finalizeDataTexture(r, 1, 1);
  const emissiveMap = finalizeColorTexture(e, 1, 1, maxAnisotropy);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  textureCache.set(`${key}_r`, roughnessMap);
  textureCache.set(`${key}_e`, emissiveMap);
  return { map, bumpMap, roughnessMap, emissiveMap };
}

// Whistle Board (W/L) & Neutral Section Boards
export function getSignboardTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const key = `sign_${text}_${bg}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.fillStyle = fg;
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 134, 210);
  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Cab Analog Dial Texture (Speedometer / BP-FP Air Gauge / kN Meter)
export function getCabDialTexture(
  title: string,
  unit: string,
  maxVal: number,
  step: number,
  accentColor: string
): THREE.CanvasTexture {
  const key = `dial_${title}_${maxVal}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#0D1218';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Ticks from 135 deg to 405 deg (270 deg sweep)
  const startAng = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (let v = 0; v <= maxVal; v += step) {
    const frac = v / maxVal;
    const ang = startAng + frac * sweep;
    const x1 = 128 + Math.cos(ang) * 90;
    const y1 = 128 + Math.sin(ang) * 90;
    const x2 = 128 + Math.cos(ang) * 108;
    const y2 = 128 + Math.sin(ang) * 108;
    ctx.strokeStyle = frac > 0.8 ? '#EF4444' : '#E2E8F0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const lx = 128 + Math.cos(ang) * 70;
    const ly = 128 + Math.sin(ang) * 70;
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(v), lx, ly);
  }

  ctx.fillStyle = accentColor;
  ctx.font = '700 20px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 178);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(unit, 128, 202);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Soft radial contact shadow texture for grounding trains & props
export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

// Authentic Indian Railways Kavach ATP DMI Screen Texture for 3D Cab Console
export function getKavachDmiTexture(): THREE.CanvasTexture {
  const key = 'kavach_dmi_screen';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(384, 240);

  ctx.fillStyle = '#071318';
  ctx.fillRect(0, 0, 384, 240);

  // Outer bezel frame
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 368, 224);

  // Header bar
  ctx.fillStyle = '#0D2922';
  ctx.fillRect(14, 14, 356, 42);
  ctx.fillStyle = '#34D399';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('KAVACH ATP · IR-TCAS', 24, 42);
  ctx.fillStyle = '#F59E0B';
  ctx.textAlign = 'right';
  ctx.fillText('FS MODE', 358, 42);

  // Target speed & MA telemetry grid
  ctx.strokeStyle = '#1E3A34';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 68, 162, 108);
  ctx.strokeRect(194, 68, 170, 108);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MOVEMENT AUTH', 30, 92);
  ctx.fillStyle = '#10B981';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText('CLEAR', 30, 134);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('RFID LINK OK', 30, 162);

  ctx.fillStyle = '#94A3B8';
  ctx.fillText('SIGNAL ASPECT', 204, 92);
  // 4-aspect mini indicator
  const colors = ['#22C55E', '#334155', '#334155', '#334155'];
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(226 + i * 32, 126, 10, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('CEILING MONITOR', 204, 162);

  // Bottom status bar
  ctx.fillStyle = '#0F1F26';
  ctx.fillRect(14, 188, 356, 36);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('AUTO BRAKE ARMED · SIL-4 ACTIVE', 192, 212);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Authentic Indian Railways Locomotive Front Nose Texture (Tricolor Flag + IR Crest + Class & Road Number)
export function getLocoFrontTexture(
  loco: LocomotiveSpec,
  livery: LocoLivery,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `loco_front_${loco.id}_${livery.id}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  // Base weathered hull color
  ctx.fillStyle = livery.primaryColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical grime & panel seams
  const grime = ctx.createLinearGradient(0, 0, 0, 512);
  grime.addColorStop(0, 'rgba(30,36,44,0.14)');
  grime.addColorStop(0.55, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(20,24,30,0.22)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal bold racing stripe band (matching WAP-7 red/blue wrap in Reference Image 2 & 3!)
  ctx.fillStyle = livery.stripeColor;
  ctx.fillRect(0, 290, 512, 64);
  ctx.fillStyle = livery.secondaryColor;
  ctx.fillRect(0, 354, 512, 16);

  // Lower dark steel skirt band
  ctx.fillStyle = livery.underframeColor;
  ctx.fillRect(0, 442, 512, 70);

  // Indian Tricolor Flag Emblem (left of center headlight on front nose!)
  const fx = 104;
  const fy = 298;
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(fx, fy, 74, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(fx, fy + 16, 74, 16);
  ctx.fillStyle = '#138808';
  ctx.fillRect(fx, fy + 32, 74, 16);
  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(fx + 37, fy + 24, 6, 0, Math.PI * 2);
  ctx.stroke();

  // Indian Railways Circular Red Emblem (right-center above headlight!)
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.arc(256, 250, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 250, 17, 0, Math.PI * 2);
  ctx.stroke();

  // Road Number & Class Stencils (WAP-7 / 30215 matching Reference Image 2 & 3!)
  const roadNum = loco.id === 'wap7' ? '30215' : loco.id === 'wag12b' ? '60027' : loco.id === 'wap5' ? '30042' : '40218';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(loco.classCode, 34, 412);
  ctx.textAlign = 'right';
  ctx.fillText(roadNum, 478, 412);

  // Shed marking
  ctx.fillStyle = '#334155';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ELS ${livery.shed}`, 256, 412);

  const tex = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

// White-Faced Analog Air Pressure Gauge Texture (BP / FP / BC / MR matching Reference Image 1)
export function getWhitePressureDialTexture(label: string, maxVal = 12): THREE.CanvasTexture {
  const key = `white_dial_${label}_${maxVal}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  // Metallic dark bezel
  ctx.fillStyle = '#1E242D';
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();

  // Crisp off-white vintage Indian Railways pressure dial face
  ctx.fillStyle = '#EAECEF';
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.stroke();

  const startAng = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (let v = 0; v <= maxVal; v += 1) {
    const frac = v / maxVal;
    const ang = startAng + frac * sweep;
    const isMajor = v % 2 === 0;
    const rIn = isMajor ? 82 : 94;
    const rOut = 104;
    ctx.strokeStyle = v >= maxVal - 2 ? '#B91C1C' : '#111827';
    ctx.lineWidth = isMajor ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(ang) * rIn, 128 + Math.sin(ang) * rIn);
    ctx.lineTo(128 + Math.cos(ang) * rOut, 128 + Math.sin(ang) * rOut);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = '#111827';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(v), 128 + Math.cos(ang) * 62, 128 + Math.sin(ang) * 62);
    }
  }

  ctx.fillStyle = '#1E293B';
  ctx.font = '800 22px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 178);
  ctx.fillStyle = '#475569';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('kg/cm²', 128, 202);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Brushed Dark-Steel Cab Left Switch Plate Labels (matching Reference Image 1!)
export function getCabSwitchPanelTexture(loco: LocomotiveSpec, livery: LocoLivery): THREE.CanvasTexture {
  const key = `cab_switches_${loco.id}_${livery.id}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(1024, 512);

  ctx.fillStyle = '#1D2229';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = '#3B4554';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 496);

  // Shed nameplate badge (ELS GHAZIABAD / WAP-7 30215)
  ctx.fillStyle = '#0D1117';
  ctx.fillRect(360, 18, 290, 56);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.strokeRect(360, 18, 290, 56);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`ELS ${livery.shed}`, 505, 42);
  ctx.fillText(`${loco.classCode} · ${loco.id === 'wap7' ? '30215' : '60027'}`, 505, 65);

  // Gauge caption labels
  const gaugeLabels = ['BP (BRAKE PIPE)', 'FP (FEED PIPE)', 'BC (BRAKE CYLINDER)', 'MR (MAIN RESERVOIR)'];
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '700 18px "Barlow Condensed", sans-serif';
  gaugeLabels.forEach((lbl, idx) => {
    ctx.fillText(lbl, 130 + idx * 255, 295);
  });

  // Bottom switch row captions
  const swLabels = [
    'PANTOGRAPH\nUP / DOWN',
    'VCB\nOPEN / CLOSE',
    'HEADLIGHT\nHIGH / DIM / OFF',
    'FLASHER',
    'MARKER\nLIGHTS',
    'WIPER',
    'SANDERS',
    'VCD RESET',
  ];
  ctx.font = '700 16px "Barlow Condensed", sans-serif';
  swLabels.forEach((lbl, idx) => {
    const x = 70 + idx * 124;
    const lines = lbl.split('\n');
    lines.forEach((line, li) => {
      ctx.fillText(line, x, 365 + li * 105);
    });
  });

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Live-Updating Center Digital Cab Display (Reference Image 1: Speed Arc + 25.2 kV + kN + Status Pills)
export interface LiveCanvasHandle {
  texture: THREE.CanvasTexture;
  update: (params: {
    speedKmh: number;
    maxSpeedKmh: number;
    oheKv: number;
    teKn: number;
    maxTeKn: number;
    bpBar: number;
    pantoRaised: boolean;
    vcbClosed: boolean;
    nextSignalAspect: string;
    nextSignalDistM: number;
    targetSpeedKmh: number;
    kavachState: string;
  }) => void;
}

export function createCenterCabDisplayCanvas(): LiveCanvasHandle {
  const [c, ctx] = makeCanvas(512, 340);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update: LiveCanvasHandle['update'] = (p) => {
    ctx.fillStyle = '#090D12';
    ctx.fillRect(0, 0, 512, 340);

    // Outer metallic screen bezel
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 332);

    // Top status bar
    ctx.fillStyle = '#111827';
    ctx.fillRect(10, 10, 492, 34);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('DDS · 3-PHASE MICROPROCESSOR', 20, 32);
    ctx.fillStyle = '#22C55E';
    ctx.textAlign = 'right';
    ctx.fillText('ONLINE', 490, 32);

    // Left: Glowing Green Circular Speed Arc & Digital km/h (matching Reference Image 1!)
    const cx = 148;
    const cy = 152;
    const r = 82;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    const frac = Math.min(1, p.speedKmh / Math.max(120, p.maxSpeedKmh));
    ctx.strokeStyle = p.speedKmh > p.targetSpeedKmh + 5 ? '#EF4444' : '#22C55E';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 0.78 + frac * Math.PI * 1.44);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 54px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(p.speedKmh)), cx, cy + 10);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillText('km/h', cx, cy + 36);

    // Right: Vertical OHE Voltage Bar (25.2 kV) & Tractive Effort Bar (kN)
    const drawBar = (x: number, title: string, valueText: string, fillFrac: number, color: string) => {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(title, x + 24, 74);

      ctx.fillStyle = '#111827';
      ctx.fillRect(x, 86, 48, 132);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 86, 48, 132);

      const h = Math.max(4, Math.min(1, fillFrac) * 124);
      ctx.fillStyle = color;
      ctx.fillRect(x + 4, 214 - h, 40, h);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(valueText, x + 24, 238);
    };

    drawBar(308, `${p.oheKv.toFixed(1)} kV`, 'OHE kV', p.oheKv / 30, '#38BDF8');
    drawBar(404, `${Math.round(p.teKn)} kN`, 'TE / DB', Math.abs(p.teKn) / Math.max(300, p.maxTeKn), '#60A5FA');

    // Bottom 3 Status Pills (PANTOGRAPH RAISED | VCB CLOSED | BRAKE PIPE 5.0 bar)
    const drawPill = (x: number, w: number, line1: string, line2: string, border: string, fg: string) => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(x, 260, w, 58);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, 260, w, 58);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 14px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(line1, x + w / 2, 282);
      ctx.fillStyle = fg;
      ctx.font = '700 17px "JetBrains Mono", monospace';
      ctx.fillText(line2, x + w / 2, 306);
    };

    drawPill(
      18,
      152,
      'PANTOGRAPH',
      p.pantoRaised ? 'RAISED' : 'LOWERED',
      p.pantoRaised ? '#22C55E' : '#F59E0B',
      p.pantoRaised ? '#4ADE80' : '#FBBF24'
    );
    drawPill(
      180,
      152,
      'VCB',
      p.vcbClosed ? 'CLOSED' : 'OPEN',
      p.vcbClosed ? '#22C55E' : '#EF4444',
      p.vcbClosed ? '#4ADE80' : '#F87171'
    );
    drawPill(
      342,
      152,
      'BRAKE PIPE',
      `${p.bpBar.toFixed(1)} bar`,
      p.bpBar >= 4.7 ? '#38BDF8' : '#F59E0B',
      p.bpBar >= 4.7 ? '#7DD3FC' : '#FBBF24'
    );

    texture.needsUpdate = true;
  };

  return { texture, update };
}

// Live-Updating Kavach DMI Screen (Reference Image 1 Right Display: Shield Emblem + 4-Aspect Mast + Target Speed)
export function createKavachDmiCanvas(): LiveCanvasHandle {
  const [c, ctx] = makeCanvas(512, 340);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update: LiveCanvasHandle['update'] = (p) => {
    ctx.fillStyle = '#0C121D';
    ctx.fillRect(0, 0, 512, 340);

    ctx.strokeStyle =
      p.kavachState === 'SPAD_TRIP' || p.kavachState === 'BRAKE_INTERVENTION'
        ? '#EF4444'
        : p.kavachState === 'OVERSPEED' || p.kavachState === 'APPROACH_WARN'
          ? '#F59E0B'
          : '#38BDF8';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 332);

    // Header
    ctx.fillStyle = '#131E30';
    ctx.fillRect(10, 10, 492, 42);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 24px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('KAVACH · IR-TCAS DMI', 22, 38);
    ctx.fillStyle = '#22C55E';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('FS · ON TIME', 490, 38);

    // Central Kavach Shield Emblem
    ctx.save();
    ctx.translate(210, 148);
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(54, -48);
    ctx.lineTo(48, 22);
    ctx.lineTo(0, 64);
    ctx.lineTo(-48, 22);
    ctx.lineTo(-54, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 14px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INDIAN RAILWAYS', 0, -24);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 24px "Barlow Condensed", sans-serif';
    ctx.fillText('KAVACH', 0, 12);
    ctx.fillStyle = '#22C55E';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText('SIL-4 ATP', 0, 36);
    ctx.restore();

    // Right: Live 4-Aspect Signal Mast inside Kavach DMI
    ctx.fillStyle = '#070A0F';
    ctx.fillRect(398, 66, 56, 152);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    ctx.strokeRect(398, 66, 56, 152);
    const asp = p.nextSignalAspect;
    const lamps: Array<{ y: number; color: string; on: boolean }> = [
      { y: 90, color: '#22C55E', on: asp === 'GREEN' },
      { y: 124, color: '#FACC15', on: asp === 'DOUBLE_YELLOW' },
      { y: 158, color: '#EF4444', on: asp === 'RED' },
      { y: 192, color: '#FACC15', on: asp === 'YELLOW' || asp === 'DOUBLE_YELLOW' },
    ];
    for (const l of lamps) {
      ctx.fillStyle = l.on ? l.color : '#1E293B';
      ctx.beginPath();
      ctx.arc(426, l.y, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bottom 3 Telemetry Cells: Target Speed | Signal Aspect | Distance
    ctx.fillStyle = '#111A29';
    ctx.fillRect(16, 240, 480, 82);
    ctx.strokeStyle = '#263449';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 240, 480, 82);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TARGET SPEED', 28, 266);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText(`${Math.round(p.targetSpeedKmh)} km/h`, 28, 304);

    ctx.textAlign = 'center';
    ctx.fillStyle =
      asp === 'RED' ? '#F87171' : asp === 'GREEN' ? '#4ADE80' : '#FACC15';
    ctx.font = '800 20px "Barlow Condensed", sans-serif';
    const aspectDesc =
      asp === 'DOUBLE_YELLOW'
        ? 'DOUBLE YELLOW - ATTENTION'
        : asp === 'YELLOW'
          ? 'YELLOW - CAUTION'
          : asp === 'RED'
            ? 'RED - DANGER STOP'
            : 'GREEN - PROCEED';
    ctx.fillText(aspectDesc, 264, 272);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    const distLabel =
      p.nextSignalDistM >= 1000
        ? `${(p.nextSignalDistM / 1000).toFixed(1)} km`
        : `${Math.round(p.nextSignalDistM)} m`;
    ctx.fillText(distLabel, 264, 304);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.fillText('DISTANCE', 484, 266);
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(distLabel, 484, 304);

    texture.needsUpdate = true;
  };

  return { texture, update };
}

// Concrete Trackside Kilometer / Hectometer Milepost (e.g., 124 / 4 from Reference Image 2)
export function getMilepostTexture(km: number, hecto: number): THREE.CanvasTexture {
  const key = `mp_${km}_${hecto}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(128, 256);

  ctx.fillStyle = '#DCDAD3';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#18181B';
  ctx.fillRect(16, 122, 96, 8);
  ctx.font = '800 54px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(km), 64, 72);
  ctx.fillText(String(hecto), 64, 178);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Authentic IRCTC Rail Neer & Tea/Snacks Platform Stall Fascia (matching Reference Image 3)
export function getIrctcStallTexture(): THREE.CanvasTexture {
  const key = 'irctc_stall_fascia';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 160);

  ctx.fillStyle = '#0F4C81';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(8, 8, 240, 144);
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '800 44px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('IRCTC', 128, 66);
  ctx.fillStyle = '#0284C7';
  ctx.font = '700 32px "Barlow Condensed", sans-serif';
  ctx.fillText('RAIL NEER', 128, 118);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.fillText('TEA & SNACKS', 380, 68);
  ctx.fillStyle = '#FACC15';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText('IRCTC CATERING', 380, 118);

  const tex = finalizeColorTexture(c, 1, 1, 4);
  textureCache.set(key, tex);
  return tex;
}

// Textured Prestressed Concrete Sleeper PBR Pair (Concrete Grain + Rail Seat Weathering)
export function getConcreteSleeperTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = 'concrete_sleeper_pbr';
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_b`)) {
    return { map: textureCache.get(`${key}_c`)!, bumpMap: textureCache.get(`${key}_b`)! };
  }
  const [c, ctx] = makeCanvas(256, 64);
  const [b, btx] = makeCanvas(256, 64);

  ctx.fillStyle = '#A8A39B';
  ctx.fillRect(0, 0, 256, 64);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 256, 64);

  let seed = 3191;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 600; i++) {
    const x = rand() * 256;
    const y = rand() * 64;
    const v = Math.floor(132 + rand() * 58);
    ctx.fillStyle = `rgba(${v},${v - 4},${v - 8},0.45)`;
    ctx.fillRect(x, y, 2.5, 2.5);
    const bv = Math.floor(95 + rand() * 70);
    btx.fillStyle = `rgb(${bv},${bv},${bv})`;
    btx.fillRect(x, y, 2.5, 2.5);
  }
  // Rust-stained rail seat pads at broad-gauge positions
  ctx.fillStyle = 'rgba(72,44,28,0.42)';
  ctx.fillRect(46, 0, 28, 64);
  ctx.fillRect(182, 0, 28, 64);

  const map = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 1, 1);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  return { map, bumpMap };
}

// Brushed & Subtly Weathered Metallic Loco Pilot Control Desk PBR Suite (Color + Bump + Roughness)
export function getCabDeskTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const key = 'cab_desk_brushed_pbr';
  if (
    textureCache.has(`${key}_c`) &&
    textureCache.has(`${key}_b`) &&
    textureCache.has(`${key}_r`)
  ) {
    return {
      map: textureCache.get(`${key}_c`)!,
      bumpMap: textureCache.get(`${key}_b`)!,
      roughnessMap: textureCache.get(`${key}_r`)!,
    };
  }
  const [c, ctx] = makeCanvas(512, 256);
  const [b, btx] = makeCanvas(512, 256);
  const [r, rtx] = makeCanvas(512, 256);

  ctx.fillStyle = '#242B35';
  ctx.fillRect(0, 0, 512, 256);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 512, 256);
  rtx.fillStyle = '#9C9C9C';
  rtx.fillRect(0, 0, 512, 256);

  let seed = 7717;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Fine horizontal brushed gunmetal streaks
  for (let i = 0; i < 1400; i++) {
    const x = rand() * 512;
    const y = rand() * 256;
    const len = 18 + rand() * 75;
    const a = 0.03 + rand() * 0.07;
    ctx.fillStyle = rand() > 0.5 ? `rgba(226,232,240,${a})` : `rgba(8,12,18,${a * 1.4})`;
    ctx.fillRect(x, y, len, 1.3);

    const bv = Math.floor(110 + rand() * 44);
    btx.fillStyle = `rgb(${bv},${bv},${bv})`;
    btx.fillRect(x, y, len, 1.3);

    const rv = Math.floor(125 + rand() * 55);
    rtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rtx.fillRect(x, y, len, 1.5);
  }

  // Subtle operator hand-wear polish near front desk lip & lever zones
  const wear = rtx.createRadialGradient(256, 170, 20, 256, 170, 190);
  wear.addColorStop(0, 'rgba(65,65,65,0.65)');
  wear.addColorStop(1, 'rgba(160,160,160,0)');
  rtx.fillStyle = wear;
  rtx.fillRect(0, 0, 512, 256);

  // Subtle steel sheet screw bolts & access panel seam
  ctx.strokeStyle = 'rgba(15,23,42,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 220);

  const map = finalizeColorTexture(c, 2, 1, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 2, 1);
  const roughnessMap = finalizeDataTexture(r, 2, 1);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  textureCache.set(`${key}_r`, roughnessMap);
  return { map, bumpMap, roughnessMap };
}

// Multi-Story Indian Building Facade PBR Pair (Plaster Floors, Recessed Windows, Chajja Sunshades & Balconies)
export function getIndianBuildingTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = 'indian_building_facade_pbr';
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_b`)) {
    return { map: textureCache.get(`${key}_c`)!, bumpMap: textureCache.get(`${key}_b`)! };
  }
  const [c, ctx] = makeCanvas(256, 256);
  const [b, btx] = makeCanvas(256, 256);

  // Warm stucco base (tinted per-instance via InstancedMesh color)
  ctx.fillStyle = '#E6DDD0';
  ctx.fillRect(0, 0, 256, 256);
  btx.fillStyle = '#888888';
  btx.fillRect(0, 0, 256, 256);

  // Floor slab trim lines & monsoon plaster weathering
  for (let fl = 0; fl < 3; fl++) {
    const fy = 18 + fl * 78;
    ctx.fillStyle = 'rgba(92,78,64,0.22)';
    ctx.fillRect(0, fy - 6, 256, 5);
    btx.fillStyle = '#C8C8C8';
    btx.fillRect(0, fy - 6, 256, 5);

    // 4 recessed windows with concrete chajja sunshades per story
    for (let w = 0; w < 4; w++) {
      const wx = 18 + w * 58;
      // Chajja overhang shadow
      ctx.fillStyle = '#9C9488';
      ctx.fillRect(wx - 4, fy + 4, 42, 6);
      btx.fillStyle = '#F0F0F0';
      btx.fillRect(wx - 4, fy + 4, 42, 6);

      // Recessed window box
      ctx.fillStyle = (fl + w) % 3 === 0 ? '#273444' : '#182230';
      ctx.fillRect(wx, fy + 10, 34, 42);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, fy + 10, 34, 42);
      // Window mullion bars
      ctx.beginPath();
      ctx.moveTo(wx + 17, fy + 10);
      ctx.lineTo(wx + 17, fy + 52);
      ctx.stroke();

      btx.fillStyle = '#1C1C1C';
      btx.fillRect(wx, fy + 10, 34, 42);
    }
  }

  // Parapet coping at roof edge
  ctx.fillStyle = 'rgba(68,58,48,0.28)';
  ctx.fillRect(0, 0, 256, 12);

  const map = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 1, 1);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  return { map, bumpMap };
}

// Authentic Indian Railways Platform Pillar Concrete + Blue/Yellow Paint Bands
export function getStationPillarTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'station_pillar_bands';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(128, 256);

  // Upper galvanized/light grey column paint
  ctx.fillStyle = '#D4D6D8';
  ctx.fillRect(0, 0, 128, 256);

  // Iconic Indian Railways Royal Blue lower band + Safety Yellow warning stripe + Dark plinth
  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 132, 128, 86);
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0, 114, 128, 18);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 218, 128, 38);

  const tex = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}



