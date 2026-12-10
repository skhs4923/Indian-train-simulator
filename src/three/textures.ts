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
export function getBallastTextures(maxAnisotropy = 4): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const key = 'ballast';
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_b`)) {
    return { map: textureCache.get(`${key}_c`)!, bumpMap: textureCache.get(`${key}_b`)! };
  }
  const [c, ctx] = makeCanvas(256, 256);
  const [b, btx] = makeCanvas(256, 256);

  ctx.fillStyle = '#524B45';
  ctx.fillRect(0, 0, 256, 256);
  btx.fillStyle = '#808080';
  btx.fillRect(0, 0, 256, 256);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 2200; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.5 + rand() * 3.8;
    const shade = Math.floor(62 + rand() * 68);
    const warm = Math.floor(rand() * 14);
    ctx.fillStyle = `rgb(${shade + warm},${shade + Math.floor(warm * 0.5)},${shade - 4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const bShade = Math.floor(80 + rand() * 140);
    btx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    btx.fillRect(x - r * 0.5, y - r * 0.5, r, r);
  }

  const map = finalizeColorTexture(c, 4, 80, maxAnisotropy);
  const bumpMap = finalizeDataTexture(b, 4, 80);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_b`, bumpMap);
  return { map, bumpMap };
}

// Procedural Indian countryside terrain texture (grass, red earth, laterite fields)
export function getTerrainTexture(terrain: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const key = `terrain_${terrain}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  const baseColor =
    terrain === 'desert'
      ? '#C2A378'
      : terrain === 'ghat' || terrain === 'coastal'
        ? '#3E5E35'
        : terrain === 'urban'
          ? '#656A61'
          : '#5A6E3E';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  let seed = terrain.length * 997 + 131;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 650; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 6 + rand() * 26;
    const h = 4 + rand() * 18;
    if (terrain === 'desert') {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(182,140,94,0.35)' : 'rgba(216,190,146,0.3)';
    } else if (terrain === 'ghat' || terrain === 'coastal') {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(46,84,38,0.4)' : 'rgba(118,86,56,0.28)';
    } else {
      ctx.fillStyle = rand() > 0.4 ? 'rgba(72,96,48,0.38)' : 'rgba(130,104,68,0.32)';
    }
    ctx.fillRect(x, y, w, h);
  }

  const tex = finalizeColorTexture(c, 32, 32, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

// Weathered concrete platform surface with tactile yellow safety strip
export function getPlatformTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'platform_surface';
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#8B8D8E';
  ctx.fillRect(0, 0, 256, 512);

  // Concrete tile joints
  ctx.strokeStyle = 'rgba(40,42,46,0.35)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Authentic yellow tactile warning strip along both edges
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(8, 0, 18, 512);
  ctx.fillRect(230, 0, 18, 512);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 6, 512);
  ctx.fillRect(250, 0, 6, 512);

  const tex = finalizeColorTexture(c, 1, 24, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

// Authentic yellow Indian Railways station nameboard (English + Hindi + Regional + MSL)
export function getStationNameboardTexture(station: StationInfo, maxAnisotropy = 4): THREE.CanvasTexture {
  const key = `stboard_${station.code}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(1024, 340);

  // Iconic Indian Railways Golden Yellow background
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 0, 1024, 340);

  // Black outer border frame
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 320);

  // Subtle horizontal divider hairlines
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Hindi Name (Top)
  ctx.font = '700 46px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(station.hindiName, 512, 68, 940);

  // English Name (Bold Center)
  ctx.font = '800 58px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(station.name.toUpperCase(), 512, 148, 940);

  // Regional Script Name
  if (station.regionalName && station.regionalName !== station.hindiName) {
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(station.regionalName, 512, 224, 940);
  } else {
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText(`${station.zone} ZONE · ${station.state.toUpperCase()}`, 512, 224, 940);
  }

  // Footer strip: Station Code & Elevation above Mean Sea Level (MSL)
  ctx.fillStyle = '#111827';
  ctx.fillRect(18, 272, 988, 48);
  ctx.fillStyle = '#FACC15';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText(
    `CODE: ${station.code}   |   ${station.zone} RAILWAY   |   MSL: +${station.elevationM.toFixed(1)} M`,
    512,
    296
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

// Locomotive side livery, louvers, road number & shed stencil
export function getLocoSideTexture(
  loco: LocomotiveSpec,
  livery: LocoLivery,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `loco_side_${loco.id}_${livery.id}`;
  if (textureCache.has(key)) return textureCache.get(key)!;
  const [c, ctx] = makeCanvas(1024, 256);

  // Primary body paint
  ctx.fillStyle = livery.primaryColor;
  ctx.fillRect(0, 0, 1024, 256);

  // Upper band & lower skirt
  ctx.fillStyle = livery.secondaryColor;
  ctx.fillRect(0, 0, 1024, 48);
  ctx.fillRect(0, 212, 1024, 44);

  // Iconic Indian Railways horizontal racing stripe
  ctx.fillStyle = livery.stripeColor;
  ctx.fillRect(0, 126, 1024, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 122, 1024, 4);
  ctx.fillRect(0, 160, 1024, 4);

  // Engine room ventilation louvers
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  for (let i = 0; i < 6; i++) {
    const lx = 220 + i * 96;
    ctx.fillRect(lx, 56, 64, 54);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let s = 0; s < 6; s++) {
      ctx.fillRect(lx + 4, 62 + s * 8, 56, 2);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  }

  // Cab side windows at ends
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(42, 48, 86, 62);
  ctx.fillRect(896, 48, 86, 62);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 48, 86, 62);
  ctx.strokeRect(896, 48, 86, 62);

  // Indian Railways Class, Road Number & Shed Stencil
  const roadNumber = `${livery.numberPrefix}72`;
  const isLight = livery.primaryColor.toLowerCase().startsWith('#e') || livery.primaryColor.toLowerCase().startsWith('#f');
  ctx.fillStyle = isLight ? '#111827' : '#F8FAFC';
  ctx.font = '800 32px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`INDIAN RAILWAYS  ·  ${loco.classCode}  ·  ${roadNumber}  (${livery.shed})`, 512, 194);

  const tex = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

// Passenger coach side livery with windows, doors & coach number (day + night emissive map)
export function getCoachSideTextures(
  coach: CoachSpec,
  nightGlow = false,
  maxAnisotropy = 4
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const key = `coach_${coach.id}`;
  if (textureCache.has(`${key}_c`) && textureCache.has(`${key}_e`)) {
    return { map: textureCache.get(`${key}_c`)!, emissiveMap: textureCache.get(`${key}_e`)! };
  }

  const [c, ctx] = makeCanvas(1024, 256);
  const [e, etx] = makeCanvas(1024, 256);

  ctx.fillStyle = coach.primaryColor;
  ctx.fillRect(0, 0, 1024, 256);
  etx.fillStyle = '#000000';
  etx.fillRect(0, 0, 1024, 256);

  // Secondary lower/upper band
  ctx.fillStyle = coach.secondaryColor;
  ctx.fillRect(0, 148, 1024, 72);
  ctx.fillStyle = coach.stripeColor;
  ctx.fillRect(0, 138, 1024, 12);
  ctx.fillRect(0, 40, 1024, 10);

  // Doors on both ends
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(24, 48, 42, 178);
  ctx.fillRect(958, 48, 42, 178);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 48, 42, 178);
  ctx.strokeRect(958, 48, 42, 178);

  if (coach.hasWindows) {
    // 10 realistic coach windows with frames & night warm interior glow
    for (let i = 0; i < 10; i++) {
      const wx = 104 + i * 82;
      ctx.fillStyle = nightGlow ? '#FDE68A' : '#0F172A';
      ctx.fillRect(wx, 62, 62, 62);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx, 62, 62, 62);
      // Window reflection highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(wx + 4, 66, 20, 54);

      // Emissive warm cabin light mask for dusk/night
      etx.fillStyle = '#FFDF9E';
      etx.fillRect(wx + 3, 65, 56, 56);
    }
  } else {
    // EOG / Freight corrugated ribs & louvers
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 80; x < 940; x += 28) {
      ctx.fillRect(x, 36, 8, 180);
    }
  }

  // Indian Railways stencil
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`INDIAN RAILWAYS   ·   ${coach.shortCode}`, 512, 240);

  const map = finalizeColorTexture(c, 1, 1, maxAnisotropy);
  const emissiveMap = finalizeColorTexture(e, 1, 1, maxAnisotropy);
  textureCache.set(`${key}_c`, map);
  textureCache.set(`${key}_e`, emissiveMap);
  return { map, emissiveMap };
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

