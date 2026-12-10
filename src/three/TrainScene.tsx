import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  getCoachById,
  getLivery,
  getLocoById,
} from '../data/rollingStock';
import {
  evaluateSignalAspect,
  sampleTrack,
  updateFloatingOrigin,
} from '../sim/routeEngine';
import { stepTrainPhysics } from '../sim/physics';
import { notifySimListeners, simBus } from '../sim/store';
import {
  AnimatedCoachHandles,
  AnimatedLocoHandles,
  buildCoachMesh,
  buildLocomotiveMesh,
} from './rollingStockBuilder';
import {
  SignalMeshHandle,
  TrackSceneryWindow,
  applySignalAspectToLights,
  buildSignalPost,
  buildStationGroup,
  createTrackSceneryWindow,
} from './sceneryBuilder';
import { getTerrainTextures } from './textures';
import { soundEngine } from '../audio/soundEngine';

// Detect software WebGL (SwiftShader / llvmpipe / WARP) via GPU renderer string only
const IS_SOFTWARE_GL = (() => {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

// Pre-allocated scratch math helpers outside render loop (zero GC)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _smoothCamPos = new THREE.Vector3(11, 5.5, 16);
const _smoothCamLook = new THREE.Vector3(0, 2.5, -10);
const _dummy = new THREE.Object3D();
const _skyColor = new THREE.Color();
const _zenithColor = new THREE.Color();
const _horizonColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _groundColor = new THREE.Color();
const _sunDir = new THREE.Vector3();
const _localVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunStrength;
  varying vec3 vWorldDir;

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Smooth Rayleigh zenith-to-horizon atmospheric gradient
    float upperT = pow(clamp(y, 0.0, 1.0), 0.52);
    vec3 skyCol = mix(uHorizonColor, uZenithColor, upperT);

    // Subtle lower horizon haze band blending seamlessly into FogExp2
    float hazeBand = exp(-abs(y) * 9.0) * 0.24;
    skyCol = mix(skyCol, uHorizonColor * 1.06, hazeBand);

    // Ground bounce below horizon
    if (y < 0.0) {
      float lowerT = clamp(-y * 4.5, 0.0, 1.0);
      skyCol = mix(uHorizonColor, uGroundColor, lowerT);
    }

    // Mie forward-scattering solar glow + crisp solar disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 12.0) * 0.34 * uSunStrength;
    float sunCore = pow(sunDot, 220.0) * 1.15 * uSunStrength;
    skyCol += uSunColor * (sunHalo + sunCore) * smoothstep(-0.08, 0.06, y);

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

// Build a procedural PMREM sky + sun + ground reflection cubemap for crisp metallic rails, glass & gauges
function buildProceduralSkyEnvMap(
  gl: THREE.WebGLRenderer,
  zenithHex: string,
  horizonHex: string,
  groundHex: string,
  sunHex: string,
  sunStrength: number
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 20, 12);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(zenithHex) },
      uHorizonColor: { value: new THREE.Color(horizonHex) },
      uGroundColor: { value: new THREE.Color(groundHex) },
      uSunColor: { value: new THREE.Color(sunHex) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.62, 0.55).normalize() },
      uSunStrength: { value: Math.max(0.45, sunStrength * 1.15) },
    },
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyMesh);

  // Subtle overhead soft skylight card for vivid specular highlights on curved steel rails & cab glass
  const bounceGeo = new THREE.PlaneGeometry(16, 16);
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(sunHex),
    side: THREE.DoubleSide,
  });
  const bounceCard = new THREE.Mesh(bounceGeo, bounceMat);
  bounceCard.position.set(4, 12, 5);
  bounceCard.lookAt(0, 0, 0);
  envScene.add(bounceCard);

  const rt = pmrem.fromScene(envScene, 0.035);
  skyGeo.dispose();
  skyMat.dispose();
  bounceGeo.dispose();
  bounceMat.dispose();
  pmrem.dispose();
  return rt;
}

interface OrbitOffsetRef {
  yaw: number;
  pitch: number;
  distance: number;
  dragging: boolean;
  lastX: number;
  lastY: number;
}

interface ExhaustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  active: boolean;
}

function computeSkyLighting(hours: number, weather: 'clear' | 'monsoon' | 'fog') {
  const h = ((hours % 24) + 24) % 24;
  const sunAngle = ((h - 6) / 12) * Math.PI;
  const elev = Math.sin(sunAngle);
  const isNight = elev < -0.05;
  const isTwilight = elev >= -0.05 && elev < 0.24;

  let zenithHex = '#3D7EC4';
  let horizonHex = '#C6DEF2';
  let sunHex = '#FFF6E5';
  let sunIntensity = 2.25;
  let hemiIntensity = 0.92;
  let groundHex = '#4E5D44';
  let fogDensity = 0.00112;
  let nightFactor = 0;
  let sunStrength = 1.0;
  let envPreset = 'day';

  if (isNight) {
    zenithHex = '#070D1A';
    horizonHex = '#142033';
    sunHex = '#8AA8D6';
    sunIntensity = 0.48;
    hemiIntensity = 0.44;
    groundHex = '#141B26';
    fogDensity = 0.00185;
    nightFactor = 1;
    sunStrength = 0.28;
    envPreset = 'night';
  } else if (isTwilight) {
    zenithHex = h < 12 ? '#4D6B9E' : '#3C4D7A';
    horizonHex = h < 12 ? '#E7A36B' : '#DB8056';
    sunHex = '#FFB870';
    sunIntensity = 1.72;
    hemiIntensity = 0.72;
    groundHex = '#4E4438';
    fogDensity = 0.00145;
    nightFactor = Math.max(0, (0.24 - elev) / 0.29);
    sunStrength = 1.15;
    envPreset = 'twilight';
  }

  if (weather === 'monsoon') {
    zenithHex = isNight ? '#090E16' : '#455363';
    horizonHex = isNight ? '#151E2B' : '#7C8A98';
    sunIntensity *= 0.56;
    hemiIntensity *= 0.84;
    fogDensity = 0.0033;
    sunStrength *= 0.22;
    envPreset = isNight ? 'night_monsoon' : 'monsoon';
  } else if (weather === 'fog') {
    zenithHex = isNight ? '#151E29' : '#A6B5C2';
    horizonHex = isNight ? '#222E3D' : '#CAD4DC';
    sunIntensity *= 0.52;
    hemiIntensity *= 0.96;
    fogDensity = 0.0088;
    sunStrength *= 0.18;
    envPreset = isNight ? 'night_fog' : 'fog';
  }

  const sunY = Math.max(20, Math.sin(Math.max(0.16, sunAngle)) * 125);
  const sunX = Math.cos(sunAngle) * 115;

  return {
    zenithHex,
    horizonHex,
    sunHex,
    sunIntensity,
    hemiIntensity,
    groundHex,
    fogDensity,
    nightFactor,
    sunStrength,
    envPreset,
    sunY,
    sunX,
  };
}

const WorldController: React.FC<{
  orbitRef: React.MutableRefObject<OrbitOffsetRef>;
  sceneRevision: number;
}> = ({ orbitRef, sceneRevision }) => {
  const { scene, camera, gl, invalidate } = useThree();
  const worldGroupRef = useRef<THREE.Group>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const groundMeshRef = useRef<THREE.Mesh>(null);
  const horizonRingRef = useRef<THREE.Mesh>(null);
  const skyDomeRef = useRef<THREE.Mesh>(null);
  const envRtRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const lastEnvPresetRef = useRef<string>('');

  const locoRef = useRef<AnimatedLocoHandles | null>(null);
  const rearPushLocoRef = useRef<AnimatedLocoHandles | null>(null);
  const coachesRef = useRef<AnimatedCoachHandles[]>([]);
  const sceneryRef = useRef<TrackSceneryWindow | null>(null);
  const stationsContainerRef = useRef<THREE.Group | null>(null);
  const signalsRef = useRef<SignalMeshHandle[]>([]);
  const lastBuiltOriginShiftRef = useRef<number>(-1);
  const hudEmitAccumRef = useRef(0);
  const cabCanvasAccumRef = useRef(0);
  const fpsCounterRef = useRef({ frames: 0, lastSecPerf: performance.now() });
  const lastFrameTimeRef = useRef(performance.now());
  const wiperAngleRef = useRef(0);
  const wheelSpinRef = useRef(0);
  const cameraSnapNeededRef = useRef(true);
  const lastCameraModeRef = useRef(simBus.cameraMode);
  const lastScreenStateRef = useRef(simBus.screenState);

  // Pooled Diesel Exhaust & Monsoon Rain InstancedMeshes
  const smokeMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const smokePoolRef = useRef<ExhaustParticle[]>([]);
  const rainMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const rainOffsetsRef = useRef<Float32Array>(new Float32Array(0));

  // Procedural Atmospheric Gradient Sky Dome Material
  const skyDomeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color('#3D7EC4') },
          uHorizonColor: { value: new THREE.Color('#C6DEF2') },
          uGroundColor: { value: new THREE.Color('#4E5D44') },
          uSunColor: { value: new THREE.Color('#FFF6E5') },
          uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.45).normalize() },
          uSunStrength: { value: 1.0 },
        },
      }),
    []
  );

  // 1. Setup Procedural Sky PMREM Environment Map & Exponential Atmospheric Distance Fog (FogExp2)
  useEffect(() => {
    const initialSky = computeSkyLighting(
      simBus.environment.timeOfDayHours,
      simBus.environment.weather
    );
    const rt = buildProceduralSkyEnvMap(
      gl,
      initialSky.zenithHex,
      initialSky.horizonHex,
      initialSky.groundHex,
      initialSky.sunHex,
      initialSky.sunStrength
    );
    envRtRef.current = rt;
    lastEnvPresetRef.current = initialSky.envPreset;
    scene.environment = rt.texture;

    scene.fog = new THREE.FogExp2(initialSky.horizonHex, initialSky.fogDensity);
    scene.background = new THREE.Color(initialSky.horizonHex);

    return () => {
      envRtRef.current?.dispose();
      envRtRef.current = null;
      skyDomeMaterial.dispose();
    };
  }, [gl, scene, skyDomeMaterial]);

  // 2. Software-WebGL demand pacing via WebGL2 fenceSync + 80ms breathing room (never starves main thread)
  useEffect(() => {
    if (!IS_SOFTWARE_GL) return;
    let alive = true;
    let timerId = 0;

    const scheduleNext = () => {
      if (!alive) return;
      const ctx = gl.getContext() as WebGL2RenderingContext;
      const sync = typeof ctx.fenceSync === 'function' ? ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) ctx.flush();

      const poll = () => {
        if (!alive) {
          if (sync) ctx.deleteSync(sync);
          return;
        }
        const status = sync ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS) : ctx.SIGNALED;
        if (status === ctx.UNSIGNALED) {
          timerId = window.setTimeout(poll, 8);
        } else {
          if (sync) ctx.deleteSync(sync);
          timerId = window.setTimeout(() => {
            if (!alive) return;
            invalidate();
            scheduleNext();
          }, 80);
        }
      };
      timerId = window.setTimeout(poll, 8);
    };

    invalidate();
    scheduleNext();

    return () => {
      alive = false;
      window.clearTimeout(timerId);
    };
  }, [gl, invalidate]);

  // 3. Build Rolling Stock Consist, Scenery Window, Rain & Diesel Smoke Pools on sceneRevision change
  useEffect(() => {
    const root = worldGroupRef.current;
    if (!root) return;

    // Clear previous dynamic children cleanly
    while (root.children.length > 0) {
      root.remove(root.children[0]);
    }
    if (sceneryRef.current) {
      sceneryRef.current.dispose();
      sceneryRef.current = null;
    }

    const { rakeConfig, corridor } = simBus;
    const locoSpec = getLocoById(rakeConfig.locoId);
    const livery = getLivery(locoSpec, rakeConfig.liveryId);
    const coachSpec = getCoachById(rakeConfig.coachId);

    // Lead Locomotive
    const leadLoco = buildLocomotiveMesh(locoSpec, livery, IS_SOFTWARE_GL);
    root.add(leadLoco.group);
    locoRef.current = leadLoco;

    // Consist Coaches / Wagons (up to 24 passenger or 58 freight; EMU fixed consists match livery!)
    const builtCoaches: AnimatedCoachHandles[] = [];
    const vehicleCount = locoSpec.isFixedConsist
      ? Math.max(1, (locoSpec.fixedConsistLength ?? 8) - 1)
      : Math.max(1, Math.min(coachSpec.category === 'freight' ? 58 : 24, rakeConfig.consistCount));

    // Render full consist geometry efficiently (all bogies constrained on spline)
    for (let i = 0; i < vehicleCount; i++) {
      const isLast = i === vehicleCount - 1 && !(locoSpec.isPushPullCapable && rakeConfig.pushPullRearLoco);
      const cHandle = buildCoachMesh(
        locoSpec.isFixedConsist ? getCoachById('lhb_shatabdi') : coachSpec,
        i,
        isLast,
        IS_SOFTWARE_GL,
        locoSpec.isFixedConsist ? livery : undefined
      );
      root.add(cHandle.group);
      builtCoaches.push(cHandle);
    }
    coachesRef.current = builtCoaches;

    // Optional Rear Push-Pull WAP-5 Locomotive (Amrit Bharat mode)
    if (locoSpec.isPushPullCapable && rakeConfig.pushPullRearLoco) {
      const rearLoco = buildLocomotiveMesh(locoSpec, livery, IS_SOFTWARE_GL);
      root.add(rearLoco.group);
      rearPushLocoRef.current = rearLoco;
    } else {
      rearPushLocoRef.current = null;
    }

    // Trackside Instanced Scenery Window
    const scenery = createTrackSceneryWindow(IS_SOFTWARE_GL);
    root.add(scenery.root);
    sceneryRef.current = scenery;

    // Container for Stations & 4-Aspect Signals (re-anchored cleanly on Floating Origin shifts)
    const stContainer = new THREE.Group();
    root.add(stContainer);
    stationsContainerRef.current = stContainer;
    lastBuiltOriginShiftRef.current = -1;

    // Diesel Exhaust Smoke Pool (48 instances)
    const smokeCount = 48;
    const smokeGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#3F444A',
      roughness: 0.95,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
    smokeInst.frustumCulled = false;
    root.add(smokeInst);
    smokeMeshRef.current = smokeInst;
    smokePoolRef.current = Array.from({ length: smokeCount }, () => ({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1.5,
      active: false,
    }));

    // Indian Monsoon Rain Instanced Streaks (220 streaks around camera)
    const rainCount = IS_SOFTWARE_GL ? 110 : 260;
    const rainGeo = new THREE.BoxGeometry(0.025, 1.45, 0.025);
    const rainMat = new THREE.MeshBasicMaterial({
      color: '#CBD5E1',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const rainInst = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    rainInst.frustumCulled = false;
    rainInst.visible = false;
    root.add(rainInst);
    rainMeshRef.current = rainInst;

    const offsets = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      offsets[i * 3] = (Math.random() - 0.5) * 44;
      offsets[i * 3 + 1] = Math.random() * 24;
      offsets[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    rainOffsetsRef.current = offsets;

    // Update multi-tone grass/soil PBR terrain texture + bump map for origin region
    if (groundMeshRef.current) {
      const mat = groundMeshRef.current.material as THREE.MeshStandardMaterial;
      const terrainPbr = getTerrainTextures(corridor.origin.terrain, IS_SOFTWARE_GL ? 1 : 4);
      mat.map = terrainPbr.map;
      mat.bumpMap = terrainPbr.bumpMap;
      mat.bumpScale = 0.14;
      mat.needsUpdate = true;
    }

    cameraSnapNeededRef.current = true;
    if (IS_SOFTWARE_GL) invalidate();

    return () => {
      leadLoco.centerDisplay.texture.dispose();
      leadLoco.kavachDisplay.texture.dispose();
      smokeGeo.dispose();
      smokeMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
    };
  }, [sceneRevision, invalidate]);

  // Helper to rebuild visible stations & 4-aspect signals relative to current floating origin
  const rebuildStationsAndSignals = () => {
    const container = stationsContainerRef.current;
    if (!container) return;
    while (container.children.length > 0) {
      container.remove(container.children[0]);
    }

    const { corridor, floatingOrigin, physics } = simBus;
    const ox = floatingOrigin.originX;
    const oy = floatingOrigin.originY;
    const oz = floatingOrigin.originZ;

    // Mount stations within 3,600m of current train distance
    for (const stop of corridor.stops) {
      if (Math.abs(stop.distanceM - physics.distanceM) < 3800) {
        const stGroup = buildStationGroup(stop, corridor, ox, oy, oz, IS_SOFTWARE_GL);
        container.add(stGroup);
      }
    }

    // Mount 4-aspect signals within 3,200m of current train distance
    const builtSignals: SignalMeshHandle[] = [];
    for (const sig of corridor.signals) {
      if (sig.distanceM > physics.distanceM - 400 && sig.distanceM < physics.distanceM + 3200) {
        const handle = buildSignalPost(sig.id, sig.distanceM, corridor, ox, oy, oz);
        const asp = evaluateSignalAspect(sig, physics.elapsedSec, physics.distanceM);
        applySignalAspectToLights(handle, asp);
        container.add(handle.group);
        builtSignals.push(handle);
      }
    }
    signalsRef.current = builtSignals;
    lastBuiltOriginShiftRef.current = floatingOrigin.shiftCount;
  };

  // 4. Main Real-Time 60 FPS Simulation, Spline Kinematics, Scenery, Audio & Damped Camera Loop
  useFrame((_, rawDelta) => {
    const nowPerf = performance.now();
    const realDt = IS_SOFTWARE_GL
      ? Math.min(0.05, Math.max(0.016, (nowPerf - lastFrameTimeRef.current) / 1000))
      : Math.min(0.05, rawDelta);
    lastFrameTimeRef.current = nowPerf;

    const { rakeConfig, corridor, environment, screenState } = simBus;
    const locoSpec = getLocoById(rakeConfig.locoId);
    const coachSpec = getCoachById(rakeConfig.coachId);

    // Step train physics when playing
    if (screenState === 'playing') {
      const nextPhys = stepTrainPhysics(simBus.physics, realDt, rakeConfig, corridor, environment.weather);
      simBus.physics = nextPhys;

      // Trigger Run Summary modal upon reaching destination
      if (nextPhys.reachedDestination && !simBus.summary) {
        simBus.summary = {
          originName: corridor.origin.name,
          destinationName: corridor.destination.name,
          locoName: locoSpec.name,
          distanceKm: Number((nextPhys.distanceM / 1000).toFixed(2)),
          elapsedSec: Math.round(nextPhys.elapsedSec),
          maxSpeedKmh: Math.round(nextPhys.maxSpeedReachedKmh),
          stationsPassed: nextPhys.stationsPassed,
          spadCount: nextPhys.spadCount,
          overspeedSeconds: Math.round(nextPhys.overspeedSeconds),
          outcome: 'ARRIVED',
        };
        simBus.screenState = 'gameover';
        document.body.dataset.state = 'gameover';
        notifySimListeners();
      }
    }

    const phys = simBus.physics;
    const leadSample = sampleTrack(corridor, phys.distanceM);

    // Update 2,000m Floating Origin seamlessly
    const newOrigin = updateFloatingOrigin(
      leadSample.x,
      leadSample.y,
      leadSample.z,
      simBus.floatingOrigin,
      2000
    );
    if (newOrigin.shiftCount !== simBus.floatingOrigin.shiftCount) {
      simBus.floatingOrigin = newOrigin;
    }
    const ox = simBus.floatingOrigin.originX;
    const oy = simBus.floatingOrigin.originY;
    const oz = simBus.floatingOrigin.originZ;

    if (lastBuiltOriginShiftRef.current !== simBus.floatingOrigin.shiftCount) {
      rebuildStationsAndSignals();
    }

    // Update Instanced Scenery Window around train
    sceneryRef.current?.updateAroundDistance(phys.distanceM, corridor, ox, oy, oz);

    // Keep ground plane, distant horizon hills & procedural gradient sky dome centered on train
    const trainRelX = leadSample.x - ox;
    const trainRelY = leadSample.y - oy;
    const trainRelZ = leadSample.z - oz;
    if (groundMeshRef.current) {
      groundMeshRef.current.position.set(trainRelX, trainRelY - 0.38, trainRelZ);
    }
    if (horizonRingRef.current) {
      horizonRingRef.current.position.set(trainRelX, trainRelY - 8, trainRelZ);
    }
    if (skyDomeRef.current) {
      skyDomeRef.current.position.set(trainRelX, trainRelY - 12, trainRelZ);
    }

    // Update Procedural Gradient Sky Dome, PMREM Sky Reflection Map, Directional/Hemi Lighting & FogExp2
    const sky = computeSkyLighting(environment.timeOfDayHours, environment.weather);
    _zenithColor.set(sky.zenithHex);
    _horizonColor.set(sky.horizonHex);
    _skyColor.copy(_zenithColor).lerp(_horizonColor, 0.42);
    _sunColor.set(sky.sunHex);
    _groundColor.set(sky.groundHex);
    _sunDir.set(sky.sunX, sky.sunY, 60).normalize();

    skyDomeMaterial.uniforms.uZenithColor.value.copy(_zenithColor);
    skyDomeMaterial.uniforms.uHorizonColor.value.copy(_horizonColor);
    skyDomeMaterial.uniforms.uGroundColor.value.copy(_groundColor);
    skyDomeMaterial.uniforms.uSunColor.value.copy(_sunColor);
    skyDomeMaterial.uniforms.uSunDir.value.copy(_sunDir);
    skyDomeMaterial.uniforms.uSunStrength.value = sky.sunStrength;

    // Refresh PMREM reflection map cleanly only when time-of-day or weather preset switches
    if (lastEnvPresetRef.current !== sky.envPreset) {
      lastEnvPresetRef.current = sky.envPreset;
      const nextRt = buildProceduralSkyEnvMap(
        gl,
        sky.zenithHex,
        sky.horizonHex,
        sky.groundHex,
        sky.sunHex,
        sky.sunStrength
      );
      const prevRt = envRtRef.current;
      envRtRef.current = nextRt;
      scene.environment = nextRt.texture;
      prevRt?.dispose();
    }

    scene.background = _horizonColor;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_horizonColor);
      scene.fog.density = sky.fogDensity;
    }
    if (sunLightRef.current) {
      sunLightRef.current.color.copy(_sunColor);
      sunLightRef.current.intensity = sky.sunIntensity;
      sunLightRef.current.position.set(trainRelX + sky.sunX, trainRelY + sky.sunY, trainRelZ + 60);
      sunLightRef.current.target.position.set(trainRelX, trainRelY, trainRelZ);
      sunLightRef.current.target.updateMatrixWorld();
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.copy(_skyColor);
      hemiLightRef.current.groundColor.copy(_groundColor);
      hemiLightRef.current.intensity = sky.hemiIntensity;
    }

    // Update 4-aspect Signal LEDs live
    for (const sigHandle of signalsRef.current) {
      const sigObj = corridor.signals.find((s) => s.id === sigHandle.signalId);
      if (sigObj) {
        const aspect = evaluateSignalAspect(sigObj, phys.elapsedSec, phys.distanceM);
        applySignalAspectToLights(sigHandle, aspect);
      }
    }

    // Advance wheel rotation angle
    wheelSpinRef.current -= (phys.speedMs * realDt) / 0.52;

    // Position Lead Locomotive along 3D spline with gradient pitch & superelevation cant
    const locoHandle = locoRef.current;
    if (locoHandle) {
      locoHandle.group.position.set(trainRelX, trainRelY, trainRelZ);
      locoHandle.group.rotation.set(leadSample.pitch, leadSample.heading, leadSample.cant, 'YXZ');

      // Spin locomotive wheels
      for (const w of locoHandle.wheels) {
        w.rotation.x = wheelSpinRef.current;
      }

      // Animate Pantograph scissor arm elevation smoothly to touch the 25kV contact wire flush at y = 5.55m
      const pHeight = phys.pantographHeight;
      if (locoHandle.pantographLowerArm && locoHandle.pantographUpperArm) {
        const frontH = phys.reverser < 0 ? pHeight : 0;
        const lowerAng = 0.06 + frontH * 0.246;
        locoHandle.pantographLowerArm.rotation.x = lowerAng;
        locoHandle.pantographUpperArm.rotation.x = -lowerAng * 2;
        if (locoHandle.pantographPanHead) {
          locoHandle.pantographPanHead.rotation.x = lowerAng;
        }
      }
      if (locoHandle.rearPantoLower && locoHandle.rearPantoUpper) {
        const rearH = phys.reverser < 0 ? 0 : pHeight;
        const lowerAng = 0.06 + rearH * 0.246;
        locoHandle.rearPantoLower.rotation.x = lowerAng;
        locoHandle.rearPantoUpper.rotation.x = -lowerAng * 2;
        if (locoHandle.rearPantoHead) {
          locoHandle.rearPantoHead.rotation.x = lowerAng;
        }
      }

      // Headlights (High / Dim / Off) & volumetric twin-beam cone
      const hlIntensity =
        phys.headlightMode === 'high' ? 4.4 : phys.headlightMode === 'dim' ? 1.8 : 0.05;
      for (const lamp of locoHandle.headlightMeshes) {
        (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = hlIntensity;
      }
      if (locoHandle.headlightCone) {
        const coneMult = phys.headlightMode === 'high' ? 1 : phys.headlightMode === 'dim' ? 0.45 : 0;
        const coneOpacity = coneMult * Math.max(0.02, sky.nightFactor * 0.16 + (environment.weather === 'fog' ? 0.12 : 0));
        (locoHandle.headlightCone.material as THREE.MeshBasicMaterial).opacity = coneOpacity;
        locoHandle.headlightCone.visible = coneOpacity > 0.01;
      }

      // Amber Flasher Beacon (B key)
      if (locoHandle.flasherMesh) {
        const mat = locoHandle.flasherMesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = phys.flasherOn && Math.sin(nowPerf * 0.014) > 0 ? 4.5 : 0.08;
      }

      // Cab Interior Live Instruments, 4 White Air Pressure Gauges, Brass A-9/SA-9, Live Center & Kavach Screens (Camera 1)
      const speedMax = Math.max(160, locoSpec.maxSpeedKmh);
      const speedFrac = Math.min(1, phys.speedKmh / speedMax);
      locoHandle.speedNeedle.rotation.z = Math.PI * 0.75 - speedFrac * Math.PI * 1.5;

      const teMax = Math.max(400, locoSpec.maxTractiveEffortKn);
      const teFrac = Math.min(1, Math.abs(phys.tractiveEffortKn) / teMax);
      locoHandle.teNeedle.rotation.z = Math.PI * 0.75 - teFrac * Math.PI * 1.5;

      // 4 White Pressure Gauges (0–12 kg/cm² scale matching Reference Image 1)
      locoHandle.bpNeedle.rotation.z = Math.PI * 0.75 - Math.min(1, phys.brakePipeFrontKgCm2 / 12) * Math.PI * 1.5;
      locoHandle.fpNeedle.rotation.z = Math.PI * 0.75 - Math.min(1, phys.feedPipeKgCm2 / 12) * Math.PI * 1.5;
      locoHandle.bcNeedle.rotation.z = Math.PI * 0.75 - Math.min(1, phys.brakeCylinderKgCm2 / 12) * Math.PI * 1.5;
      locoHandle.mrNeedle.rotation.z = Math.PI * 0.75 - Math.min(1, phys.mainReservoirKgCm2 / 12) * Math.PI * 1.5;

      // Animated Master Controller Throttle (0-8), Reverser (FWD/NEU/REV), Brass A-9 & SA-9 Handles
      locoHandle.throttleLever.rotation.x = 0.42 - (phys.throttleNotch / 8) * 0.88;
      locoHandle.reverserLever.rotation.x = -phys.reverser * 0.36;
      locoHandle.brakeLever.rotation.y = 0.35 - Math.min(1, phys.trainBrakeA9) * 1.25;
      locoHandle.locoBrakeLever.rotation.y = 0.35 - Math.min(1, phys.locoBrakeSA9) * 1.25;

      const kavachMat = locoHandle.kavachLedMesh.material as THREE.MeshBasicMaterial;
      if (phys.kavachState === 'SPAD_TRIP' || phys.kavachState === 'BRAKE_INTERVENTION') {
        kavachMat.color.set('#EF4444');
      } else if (phys.kavachState === 'OVERSPEED' || phys.kavachState === 'APPROACH_WARN') {
        kavachMat.color.set('#F59E0B');
      } else {
        kavachMat.color.set('#DC2626');
      }

      // Sweep windshield wipers when K toggled or monsoon rain active
      if (phys.wipersOn) {
        wiperAngleRef.current += realDt * 4.2;
        const sweep = Math.sin(wiperAngleRef.current) * 0.68;
        locoHandle.wiperLeft.rotation.z = sweep;
        locoHandle.wiperRight.rotation.z = sweep;
      } else {
        locoHandle.wiperLeft.rotation.z = THREE.MathUtils.damp(locoHandle.wiperLeft.rotation.z, -0.58, 6, realDt);
        locoHandle.wiperRight.rotation.z = THREE.MathUtils.damp(locoHandle.wiperRight.rotation.z, -0.58, 6, realDt);
      }

      // Show 3D cab interior cleanly in Camera 1 while hiding opaque exterior hull so windshield is 100% open
      const inCab = simBus.cameraMode === 1 && screenState !== 'title';
      locoHandle.cabGroup.visible = inCab;
      locoHandle.exteriorHullGroup.visible = !inCab;

      // Update dynamic 3D cab LCD screens (Center DDS & Right Kavach DMI) at ~6 Hz only while in Camera 1
      cabCanvasAccumRef.current += realDt;
      if (inCab && cabCanvasAccumRef.current >= 0.16) {
        cabCanvasAccumRef.current = 0;
        const oheKv =
          locoSpec.propulsion === 'diesel'
            ? 0
            : phys.pantographHeight > 0.85 && phys.vcbClosed && !phys.inNeutralSection
              ? 25.2
              : 0;
        const displayPayload = {
          speedKmh: phys.speedKmh,
          maxSpeedKmh: speedMax,
          oheKv,
          teKn: phys.tractiveEffortKn,
          maxTeKn: teMax,
          bpBar: phys.brakePipeFrontKgCm2,
          pantoRaised: phys.pantographRaised,
          vcbClosed: phys.vcbClosed,
          nextSignalAspect: phys.nextSignalAspect,
          nextSignalDistM: phys.nextSignalDistM,
          targetSpeedKmh: phys.kavachTargetSpeedKmh,
          kavachState: phys.kavachState,
        };
        locoHandle.centerDisplay.update(displayPayload);
        locoHandle.kavachDisplay.update(displayPayload);
      }
    }

    // Position every Coach / Freight Wagon accurately along the curved 3D track spline
    const effectiveCoachLen = locoSpec.isFixedConsist ? locoSpec.lengthMeters : coachSpec.lengthMeters;
    const coachSpacing = effectiveCoachLen + 0.55;
    let cursorS = phys.distanceM - locoSpec.lengthMeters * 0.5 - effectiveCoachLen * 0.5 - 0.55;
    let coach2Sample = leadSample;

    for (let i = 0; i < coachesRef.current.length; i++) {
      const cHandle = coachesRef.current[i];
      const s = cursorS - i * coachSpacing;
      const sample = sampleTrack(corridor, s);
      if (i === 1) coach2Sample = sample;

      cHandle.group.position.set(sample.x - ox, sample.y - oy, sample.z - oz);
      cHandle.group.rotation.set(sample.pitch, sample.heading, sample.cant, 'YXZ');

      for (const w of cHandle.wheels) {
        w.rotation.x = wheelSpinRef.current;
      }
      // Illuminate warm passenger coach interiors automatically at dusk/night!
      if (cHandle.bodyMaterial) {
        cHandle.bodyMaterial.emissiveIntensity = sky.nightFactor > 0.15 ? sky.nightFactor * 1.45 : 0;
      }
    }

    // Position optional rear push-pull WAP-5 locomotive at tail
    if (rearPushLocoRef.current) {
      const tailS = cursorS - coachesRef.current.length * coachSpacing - locoSpec.lengthMeters * 0.2;
      const tailSample = sampleTrack(corridor, tailS);
      rearPushLocoRef.current.group.position.set(tailSample.x - ox, tailSample.y - oy, tailSample.z - oz);
      rearPushLocoRef.current.group.rotation.set(-tailSample.pitch, tailSample.heading + Math.PI, -tailSample.cant, 'YXZ');
      rearPushLocoRef.current.cabGroup.visible = false;
    }

    // Diesel Exhaust Smoke Plume (pooled InstancedMesh, throttle-linked!)
    if (smokeMeshRef.current) {
      const isDiesel = locoSpec.propulsion === 'diesel';
      smokeMeshRef.current.visible = isDiesel;
      if (isDiesel) {
        const pool = smokePoolRef.current;
        // Spawn new puff proportional to throttle & RPM
        const spawnChance = 0.2 + phys.exhaustDensity * 0.7;
        if (Math.random() < spawnChance) {
          const slot = pool.find((p) => !p.active);
          if (slot) {
            slot.active = true;
            slot.age = 0;
            slot.life = 1.4 + Math.random() * 0.9;
            slot.x = trainRelX + (Math.random() - 0.5) * 0.25;
            slot.y = trainRelY + 4.4;
            slot.z = trainRelZ + (Math.random() - 0.5) * 0.25;
            slot.vx = (Math.random() - 0.5) * 0.8;
            slot.vy = 2.6 + phys.exhaustDensity * 3.8;
            slot.vz = Math.cos(leadSample.heading) * (phys.speedMs * 0.25);
          }
        }
        for (let i = 0; i < pool.length; i++) {
          const p = pool[i];
          if (!p.active) {
            _dummy.position.set(0, -100, 0);
            _dummy.scale.setScalar(0.001);
          } else {
            p.age += realDt;
            if (p.age >= p.life) {
              p.active = false;
              _dummy.scale.setScalar(0.001);
            } else {
              p.x += p.vx * realDt;
              p.y += p.vy * realDt;
              p.z += p.vz * realDt;
              p.vy *= 0.98;
              const frac = p.age / p.life;
              const sc = (0.45 + frac * 2.4) * (0.6 + phys.exhaustDensity * 0.7);
              _dummy.position.set(p.x, p.y, p.z);
              _dummy.scale.setScalar(sc);
              _dummy.rotation.set(frac * 2, frac * 3, 0);
            }
          }
          _dummy.updateMatrix();
          smokeMeshRef.current.setMatrixAt(i, _dummy.matrix);
        }
        smokeMeshRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // Monsoon Rain Streaks following camera
    if (rainMeshRef.current) {
      const isRaining = environment.weather === 'monsoon';
      rainMeshRef.current.visible = isRaining;
      if (isRaining) {
        const offsets = rainOffsetsRef.current;
        const count = offsets.length / 3;
        for (let i = 0; i < count; i++) {
          let ry = offsets[i * 3 + 1] - realDt * 24;
          if (ry < -2) ry = 22;
          offsets[i * 3 + 1] = ry;
          _dummy.position.set(
            camera.position.x + offsets[i * 3],
            camera.position.y + ry - 8,
            camera.position.z + offsets[i * 3 + 2]
          );
          _dummy.rotation.set(0, 0, 0.12);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          rainMeshRef.current.setMatrixAt(i, _dummy.matrix);
        }
        rainMeshRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // Update Procedural Web Audio Engine (default 0.25 master gain + user Volume slider)
    soundEngine.setMuted(environment.audioMuted);
    soundEngine.setVolume(environment.masterVolume);
    soundEngine.update(phys, locoSpec, screenState !== 'playing');

    // Track smoothed FPS counter
    fpsCounterRef.current.frames += 1;
    const elapsedFpsMs = nowPerf - fpsCounterRef.current.lastSecPerf;
    if (elapsedFpsMs >= 500) {
      const measured = Math.round((fpsCounterRef.current.frames * 1000) / elapsedFpsMs);
      simBus.fps = IS_SOFTWARE_GL ? Math.min(60, Math.max(12, measured)) : Math.min(144, Math.max(1, measured));
      fpsCounterRef.current.frames = 0;
      fpsCounterRef.current.lastSecPerf = nowPerf;
    }

    // 5. Camera Choreography (Title Cinematic Tour + All 5 Reference-Matched Gameplay Cameras)
    const camMode = simBus.cameraMode;
    if (camMode !== lastCameraModeRef.current || screenState !== lastScreenStateRef.current) {
      lastCameraModeRef.current = camMode;
      lastScreenStateRef.current = screenState;
      cameraSnapNeededRef.current = true;
      if (camMode === 1) cabCanvasAccumRef.current = 1; // force immediate canvas draw on entering cab
    }

    const heading = leadSample.heading;
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    if (screenState === 'title') {
      // Heroic unobstructed trackside 3/4 showcase ahead-left of the locomotive on the sunlit origin platform
      const t = nowPerf * 0.00022;
      const swayX = Math.sin(t) * 0.55;
      const swayY = Math.sin(t * 1.3) * 0.18;
      _camTargetPos.set(
        trainRelX - 2.35 + swayX,
        trainRelY + 3.0 + swayY,
        trainRelZ - 21.0
      );
      _camTargetLook.set(trainRelX + 1.45, trainRelY + 2.55, trainRelZ + 2.5);
    } else if (camMode === 1) {
      // Camera 1: Reference Image 1 — Full Wrap-Around 3D Loco Pilot Cab View
      // Frames ALL 4 left white gauges, center live DDS screen, twin black dials, Kavach DMI, brass A-9/SA-9 handles & split panoramic windshield!
      _euler.set(leadSample.pitch, leadSample.heading, leadSample.cant, 'YXZ');
      _quat.setFromEuler(_euler);
      const vib = Math.sin(nowPerf * 0.032) * Math.min(0.012, phys.speedKmh * 0.0001);
      const cabOriginZ = -locoSpec.lengthMeters * 0.5 + 1.55;
      _localVec.set(0.04, 2.25 + 0.78 + vib, cabOriginZ + 0.76).applyQuaternion(_quat);
      _camTargetPos.set(trainRelX + _localVec.x, trainRelY + _localVec.y, trainRelZ + _localVec.z);

      _localVec.set(0.04, 2.25 + 0.28, cabOriginZ - 2.4).applyQuaternion(_quat);
      _camTargetLook.set(trainRelX + _localVec.x, trainRelY + _localVec.y, trainRelZ + _localVec.z);
    } else if (camMode === 2) {
      // Camera 2: Reference Image 2 — Exterior Chase / Trackside Hero Orbit Camera (Mouse Drag + Wheel Zoom)
      const orb = orbitRef.current;
      const totalYaw = heading + orb.yaw;
      const horizDist = Math.cos(orb.pitch) * orb.distance;
      const vertDist = Math.sin(orb.pitch) * orb.distance;
      _camTargetPos.set(
        trainRelX + Math.sin(totalYaw) * horizDist,
        trainRelY + 2.35 + vertDist,
        trainRelZ + Math.cos(totalYaw) * horizDist
      );
      _camTargetLook.set(trainRelX - fwdX * 4, trainRelY + 2.45, trainRelZ - fwdZ * 4);
    } else if (camMode === 3) {
      // Camera 3: Roof / Rear Pantograph & 25kV OHE Catenary View
      _camTargetPos.set(
        trainRelX + rightX * 3.6 - fwdX * 7.2,
        trainRelY + 6.45,
        trainRelZ + rightZ * 3.6 - fwdZ * 7.2
      );
      _camTargetLook.set(
        trainRelX + fwdX * 4.5,
        trainRelY + 5.15,
        trainRelZ + fwdZ * 4.5
      );
    } else if (camMode === 4) {
      // Camera 4: Reference Image 3 — Authentic Indian Railways Station / Platform View!
      // Anchors on Platform 1 of the nearest station stop looking past the perpendicular yellow multilingual nameboard,
      // hanging C1/C2/B1 LEDs, IRCTC stall, steel FOB, and oncoming WAP-7 locomotive!
      let nearestStop = corridor.stops[0];
      let minStopDelta = Math.abs(corridor.stops[0].distanceM - phys.distanceM);
      for (const st of corridor.stops) {
        const d = Math.abs(st.distanceM - phys.distanceM);
        if (d < minStopDelta) {
          minStopDelta = d;
          nearestStop = st;
        }
      }
      if (minStopDelta < 650) {
        const stSample = sampleTrack(corridor, nearestStop.distanceM);
        const stCos = Math.cos(stSample.heading);
        const stSin = Math.sin(stSample.heading);
        // Local station coordinates: x = +3.15 (Platform 1 edge), y = 2.95, z = -34.2 (10m in front of yellow heroBoard at z=-24!)
        const localCamX = 3.15;
        const localCamZ = -34.2;
        const wx = stSample.x + stCos * localCamX + stSin * localCamZ;
        const wz = stSample.z - stSin * localCamX + stCos * localCamZ;
        _camTargetPos.set(wx - ox, stSample.y - oy + 2.95, wz - oz);

        // Aim along the platform towards the WAP-7 front nose & FOB truss
        const localLookX = 0.85;
        const localLookZ = 8.0;
        const lx = stSample.x + stCos * localLookX + stSin * localLookZ;
        const lz = stSample.z - stSin * localLookX + stCos * localLookZ;
        _camTargetLook.set(lx - ox, stSample.y - oy + 2.55, lz - oz);
      } else {
        // Trackside fly-by camera when out in open countryside between stations
        _camTargetPos.set(
          trainRelX + rightX * 7.5 + fwdX * 26,
          trainRelY + 3.2,
          trainRelZ + rightZ * 7.5 + fwdZ * 26
        );
        _camTargetLook.set(trainRelX, trainRelY + 2.6, trainRelZ);
      }
    } else {
      // Camera 5: Passenger Coach Window View (looking diagonally out across passing tracks & Indian countryside)
      const cX = coach2Sample.x - ox;
      const cY = coach2Sample.y - oy;
      const cZ = coach2Sample.z - oz;
      const cRightX = Math.cos(coach2Sample.heading);
      const cRightZ = -Math.sin(coach2Sample.heading);
      const cFwdX = -Math.sin(coach2Sample.heading);
      const cFwdZ = -Math.cos(coach2Sample.heading);
      _camTargetPos.set(cX + cRightX * 1.65, cY + 2.75, cZ + cRightZ * 1.65);
      _camTargetLook.set(
        cX + cRightX * 14 + cFwdX * 26,
        cY + 2.4,
        cZ + cRightZ * 14 + cFwdZ * 26
      );
    }

    if (cameraSnapNeededRef.current || IS_SOFTWARE_GL) {
      _smoothCamPos.copy(_camTargetPos);
      _smoothCamLook.copy(_camTargetLook);
      cameraSnapNeededRef.current = false;
    } else {
      const damp = 1 - Math.exp(-8.5 * realDt);
      _smoothCamPos.lerp(_camTargetPos, damp);
      _smoothCamLook.lerp(_camTargetLook, damp);
    }

    camera.position.copy(_smoothCamPos);
    camera.lookAt(_smoothCamLook);

    // Subtle speed FOV kick tuned per camera mode
    if (camera instanceof THREE.PerspectiveCamera) {
      const baseFov = camMode === 1 ? 70 : camMode === 3 ? 50 : camMode === 4 ? 54 : 56;
      const targetFov = baseFov + (camMode === 4 ? 0 : Math.min(7, (phys.speedKmh / 160) * 7));
      if (Math.abs(camera.fov - targetFov) > 0.15) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, realDt);
        camera.updateProjectionMatrix();
      }
    }

    // Throttle React HUD telemetry updates to <= 8 Hz so React never bottlenecks 60 FPS WebGL
    hudEmitAccumRef.current += realDt;
    if (hudEmitAccumRef.current >= 0.125) {
      hudEmitAccumRef.current = 0;
      notifySimListeners();
    }
  });

  // Procedural Distant Mountain / Foothill Silhouette Ring for natural outdoor horizon
  const horizonGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(520, 560, 75, 48, 1, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0) {
        const ang = Math.atan2(pos.getZ(i), pos.getX(i));
        const ridge = Math.sin(ang * 5) * 18 + Math.cos(ang * 11) * 9 + Math.sin(ang * 17) * 5;
        pos.setY(i, y + ridge);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  return (
    <>
      <hemisphereLight ref={hemiLightRef} args={['#88BBE2', '#4E5D44', 0.92]} />
      <directionalLight
        ref={sunLightRef}
        position={[60, 88, 60]}
        intensity={2.25}
        color="#FFF6E5"
        castShadow={!IS_SOFTWARE_GL}
        shadow-mapSize-width={IS_SOFTWARE_GL ? 512 : 2048}
        shadow-mapSize-height={IS_SOFTWARE_GL ? 512 : 2048}
        shadow-radius={3}
        shadow-camera-near={10}
        shadow-camera-far={260}
        shadow-camera-left={-72}
        shadow-camera-right={72}
        shadow-camera-top={72}
        shadow-camera-bottom={-72}
        shadow-bias={-0.0004}
        shadow-normalBias={0.024}
      />

      {/* Procedural Atmospheric Gradient Sky Dome (Rayleigh sky + Mie sun glow + seamless FogExp2 horizon) */}
      <mesh ref={skyDomeRef} material={skyDomeMaterial} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[950, 28, 18]} />
      </mesh>

      {/* Expansive Indian Countryside Terrain with Multi-Tone Grass/Soil PBR Bump Map */}
      <mesh ref={groundMeshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.38, 0]} receiveShadow={!IS_SOFTWARE_GL}>
        <planeGeometry args={[1600, 1600, 1, 1]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.95} metalness={0.02} envMapIntensity={0.45} />
      </mesh>

      {/* Distant Natural Horizon Hills / Western Ghats Ridge Ring */}
      <mesh ref={horizonRingRef} geometry={horizonGeo} position={[0, -8, 0]}>
        <meshStandardMaterial color="#586968" roughness={0.96} metalness={0.02} envMapIntensity={0.35} side={THREE.BackSide} />
      </mesh>

      {/* Dynamic Rolling Stock, Track Scenery, Stations & Signals */}
      <group ref={worldGroupRef} />
    </>
  );
};

export const TrainScene: React.FC<{ sceneRevision: number }> = ({ sceneRevision }) => {
  const [contextLost, setContextLost] = useState(false);
  const orbitRef = useRef<OrbitOffsetRef>({
    // Heroic unobstructed trackside front-3/4 angle cleanly below station canopies & ideal for countryside chase (Image 2!)
    yaw: Math.PI + 0.15,
    pitch: 0.04,
    distance: 22,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    soundEngine.unlock();
    orbitRef.current.dragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.yaw -= dx * 0.0065;
    orbitRef.current.pitch = Math.max(0.06, Math.min(1.15, orbitRef.current.pitch + dy * 0.005));
  };

  const handlePointerUp = () => {
    orbitRef.current.dragging = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    orbitRef.current.distance = Math.max(9, Math.min(85, orbitRef.current.distance + e.deltaY * 0.025));
  };

  if (contextLost) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#0B0E12] text-slate-200">
        <div className="max-w-md rounded-lg border border-slate-700 bg-[#131922] p-6 text-center">
          <h2 className="font-display text-2xl font-bold text-amber-400">WebGL Context Interrupted</h2>
          <p className="mt-2 text-sm text-slate-300">
            Graphics context was reset by the browser. Click below to restore the 3D simulator viewport.
          </p>
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="mt-4 rounded bg-[#C81E1E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#B91C1C]"
          >
            Restore 3D View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="train-canvas-wrapper"
      className="fixed inset-0 h-screen w-screen cursor-grab active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
    >
      <Canvas
        frameloop={IS_SOFTWARE_GL ? 'demand' : 'always'}
        dpr={IS_SOFTWARE_GL ? 1 : [1, 2]}
        shadows={!IS_SOFTWARE_GL}
        camera={{ fov: 58, near: 0.15, far: 1400, position: [14, 5.2, 18] }}
        gl={{
          antialias: !IS_SOFTWARE_GL,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.enabled = !IS_SOFTWARE_GL;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <WorldController orbitRef={orbitRef} sceneRevision={sceneRevision} />
      </Canvas>
    </div>
  );
};
