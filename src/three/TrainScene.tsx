import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
import { getTerrainTexture } from './textures';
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
const _sunColor = new THREE.Color();
const _groundColor = new THREE.Color();
const _localVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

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
  // Normalize 0..24
  const h = ((hours % 24) + 24) % 24;
  // Sun elevation curve: rises at 5:45, peaks at 12:30, sets at 18:45
  const sunAngle = ((h - 6) / 12) * Math.PI;
  const elev = Math.sin(sunAngle);
  const isNight = elev < -0.05;
  const isTwilight = elev >= -0.05 && elev < 0.24;

  let skyHex = '#7BAFD4';
  let sunHex = '#FFF6E5';
  let sunIntensity = 2.1;
  let hemiIntensity = 0.85;
  let groundHex = '#4B5742';
  let fogNear = 95;
  let fogFar = 680;
  let nightFactor = 0;

  if (isNight) {
    skyHex = '#0C1424';
    sunHex = '#8AA8D6';
    sunIntensity = 0.45;
    hemiIntensity = 0.42;
    groundHex = '#151C28';
    fogNear = 55;
    fogFar = 420;
    nightFactor = 1;
  } else if (isTwilight) {
    skyHex = h < 12 ? '#D98E54' : '#C96F4A';
    sunHex = '#FFB870';
    sunIntensity = 1.65;
    hemiIntensity = 0.7;
    groundHex = '#4E4438';
    fogNear = 80;
    fogFar = 580;
    nightFactor = Math.max(0, (0.24 - elev) / 0.29);
  } else {
    skyHex = '#88BBE2';
    sunHex = '#FFF7E8';
    sunIntensity = 2.15;
    hemiIntensity = 0.9;
    groundHex = '#566447';
  }

  if (weather === 'monsoon') {
    skyHex = isNight ? '#0B1018' : '#586776';
    sunIntensity *= 0.58;
    hemiIntensity *= 0.82;
    fogNear = 45;
    fogFar = 300;
  } else if (weather === 'fog') {
    skyHex = isNight ? '#19222E' : '#B9C4CD';
    sunIntensity *= 0.52;
    hemiIntensity *= 0.95;
    fogNear = 18;
    fogFar = 145;
  }

  return {
    skyHex,
    sunHex,
    sunIntensity,
    hemiIntensity,
    groundHex,
    fogNear,
    fogFar,
    nightFactor,
    sunY: Math.max(18, Math.sin(Math.max(0.15, sunAngle)) * 120),
    sunX: Math.cos(sunAngle) * 110,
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

  const locoRef = useRef<AnimatedLocoHandles | null>(null);
  const rearPushLocoRef = useRef<AnimatedLocoHandles | null>(null);
  const coachesRef = useRef<AnimatedCoachHandles[]>([]);
  const sceneryRef = useRef<TrackSceneryWindow | null>(null);
  const stationsContainerRef = useRef<THREE.Group | null>(null);
  const signalsRef = useRef<SignalMeshHandle[]>([]);
  const lastBuiltOriginShiftRef = useRef<number>(-1);
  const hudEmitAccumRef = useRef(0);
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

  // 1. Setup mandatory RoomEnvironment studio reflection map on mount
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    scene.fog = new THREE.Fog('#88BBE2', 95, 680);
    scene.background = new THREE.Color('#88BBE2');

    return () => {
      envTex.dispose();
    };
  }, [gl, scene]);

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

    // Update terrain material texture for origin region
    if (groundMeshRef.current) {
      const mat = groundMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.map = getTerrainTexture(corridor.origin.terrain, IS_SOFTWARE_GL ? 1 : 4);
      mat.needsUpdate = true;
    }

    cameraSnapNeededRef.current = true;
    if (IS_SOFTWARE_GL) invalidate();

    return () => {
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

    // Keep ground plane & distant horizon mountains centered under train
    const trainRelX = leadSample.x - ox;
    const trainRelY = leadSample.y - oy;
    const trainRelZ = leadSample.z - oz;
    if (groundMeshRef.current) {
      groundMeshRef.current.position.set(trainRelX, trainRelY - 0.38, trainRelZ);
    }
    if (horizonRingRef.current) {
      horizonRingRef.current.position.set(trainRelX, trainRelY - 8, trainRelZ);
    }

    // Update Sky, Warm/Cool Directional+Hemi Lighting & Horizon-Matched Fog
    const sky = computeSkyLighting(environment.timeOfDayHours, environment.weather);
    _skyColor.set(sky.skyHex);
    _sunColor.set(sky.sunHex);
    _groundColor.set(sky.groundHex);

    scene.background = _skyColor;
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(_skyColor);
      scene.fog.near = sky.fogNear;
      scene.fog.far = sky.fogFar;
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

      // Animate Pantograph arm elevation smoothly (0 = folded flat, 1 = touching 5.55m contact wire)
      const pHeight = phys.pantographHeight;
      if (locoHandle.pantographLowerArm && locoHandle.pantographUpperArm) {
        locoHandle.pantographLowerArm.rotation.x = 0.08 + pHeight * 0.56;
        locoHandle.pantographUpperArm.rotation.x = -0.14 - pHeight * 1.12;
      }
      if (locoHandle.rearPantoLower && locoHandle.rearPantoUpper) {
        // Indian Railways standard: raise rear pantograph in forward motion!
        const rearH = pHeight;
        locoHandle.rearPantoLower.rotation.x = 0.08 + rearH * 0.56;
        locoHandle.rearPantoUpper.rotation.x = -0.14 - rearH * 1.12;
      }

      // Headlights & volumetric twin-beam cone
      const hlIntensity = phys.headlightOn ? 4.2 : 0.05;
      for (const lamp of locoHandle.headlightMeshes) {
        (lamp.material as THREE.MeshStandardMaterial).emissiveIntensity = hlIntensity;
      }
      if (locoHandle.headlightCone) {
        const coneOpacity = phys.headlightOn
          ? Math.max(0.02, sky.nightFactor * 0.16 + (environment.weather === 'fog' ? 0.12 : 0))
          : 0;
        (locoHandle.headlightCone.material as THREE.MeshBasicMaterial).opacity = coneOpacity;
        locoHandle.headlightCone.visible = coneOpacity > 0.01;
      }

      // Amber Flasher Beacon (B key)
      if (locoHandle.flasherMesh) {
        const mat = locoHandle.flasherMesh.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = phys.flasherOn && Math.sin(nowPerf * 0.014) > 0 ? 4.5 : 0.08;
      }

      // Cab Interior Live Instruments, Animated Levers, Kavach DMI & Wipers (Camera 1)
      const speedMax = Math.max(120, locoSpec.maxSpeedKmh);
      const speedFrac = Math.min(1, phys.speedKmh / speedMax);
      locoHandle.speedNeedle.rotation.z = Math.PI * 0.75 - speedFrac * Math.PI * 1.5;

      const bpFrac = Math.min(1, phys.brakePipeFrontKgCm2 / 6);
      locoHandle.bpNeedle.rotation.z = Math.PI * 0.75 - bpFrac * Math.PI * 1.5;

      const teMax = Math.max(400, locoSpec.maxTractiveEffortKn);
      const teFrac = Math.min(1, Math.abs(phys.tractiveEffortKn) / teMax);
      locoHandle.teNeedle.rotation.z = Math.PI * 0.75 - teFrac * Math.PI * 1.5;

      locoHandle.throttleLever.rotation.x = -0.45 + (phys.throttleNotch / 8) * 0.9;
      locoHandle.brakeLever.rotation.x = -0.4 + Math.min(1, phys.trainBrakeA9) * 0.85;

      const kavachMat = locoHandle.kavachLedMesh.material as THREE.MeshBasicMaterial;
      if (phys.kavachState === 'SPAD_TRIP' || phys.kavachState === 'BRAKE_INTERVENTION') {
        kavachMat.color.set('#EF4444');
      } else if (phys.kavachState === 'OVERSPEED' || phys.kavachState === 'APPROACH_WARN') {
        kavachMat.color.set('#F59E0B');
      } else {
        kavachMat.color.set('#10B981');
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

    // Update Procedural Web Audio Engine
    soundEngine.setMuted(environment.audioMuted);
    soundEngine.update(phys, locoSpec, screenState !== 'playing');

    // 5. Camera Choreography (Title Cinematic Tour + All 5 Gameplay Camera Modes with Exponential Damping)
    const camMode = simBus.cameraMode;
    if (camMode !== lastCameraModeRef.current || screenState !== lastScreenStateRef.current) {
      lastCameraModeRef.current = camMode;
      lastScreenStateRef.current = screenState;
      cameraSnapNeededRef.current = camMode === 1 || camMode === 4; // snap immediately into interior cab/coach views
    }

    const heading = leadSample.heading;
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    if (screenState === 'title') {
      // Heroic unobstructed trackside 3/4 showcase ahead-left of the locomotive on the sunlit origin platform
      // Frames the entire WAP-7 nose, pantograph, LHB coaches, Platform 1 & Yellow CSMT Nameboard on the right 65%
      const t = nowPerf * 0.00022;
      const swayX = Math.sin(t) * 0.65;
      const swayY = Math.sin(t * 1.3) * 0.22;
      _camTargetPos.set(
        trainRelX - 2.3 + swayX,
        trainRelY + 3.05 + swayY,
        trainRelZ - 21.5
      );
      _camTargetLook.set(trainRelX + 1.55, trainRelY + 2.55, trainRelZ + 2.5);
    } else if (camMode === 1) {
      // Camera 1: 3D Loco Pilot Cab View (unobstructed split windshield + working analog gauges, Kavach DMI & wipers)
      _euler.set(leadSample.pitch, leadSample.heading, leadSample.cant, 'YXZ');
      _quat.setFromEuler(_euler);
      const vib = Math.sin(nowPerf * 0.032) * Math.min(0.014, phys.speedKmh * 0.00012);
      const cabLocalZ = -locoSpec.lengthMeters * 0.5 + 1.92;
      _localVec.set(0.32, 3.02 + vib, cabLocalZ).applyQuaternion(_quat);
      _camTargetPos.set(trainRelX + _localVec.x, trainRelY + _localVec.y, trainRelZ + _localVec.z);

      _localVec.set(0.28, 2.74, cabLocalZ - 16).applyQuaternion(_quat);
      _camTargetLook.set(trainRelX + _localVec.x, trainRelY + _localVec.y, trainRelZ + _localVec.z);
    } else if (camMode === 2) {
      // Camera 2: Exterior Trackside / Chase Camera (Mouse Orbit + Zoom)
      const orb = orbitRef.current;
      const totalYaw = heading + orb.yaw;
      const horizDist = Math.cos(orb.pitch) * orb.distance;
      const vertDist = Math.sin(orb.pitch) * orb.distance;
      _camTargetPos.set(
        trainRelX + Math.sin(totalYaw) * horizDist,
        trainRelY + 3.6 + vertDist,
        trainRelZ + Math.cos(totalYaw) * horizDist
      );
      _camTargetLook.set(trainRelX + fwdX * 10, trainRelY + 2.6, trainRelZ + fwdZ * 10);
    } else if (camMode === 3) {
      // Camera 3: Roof / Pantograph & 25kV OHE Catenary View
      _camTargetPos.set(
        trainRelX + rightX * 3.8 - fwdX * 5.5,
        trainRelY + 6.45,
        trainRelZ + rightZ * 3.8 - fwdZ * 5.5
      );
      _camTargetLook.set(
        trainRelX + fwdX * 7.0,
        trainRelY + 5.15,
        trainRelZ + fwdZ * 7.0
      );
    } else if (camMode === 4) {
      // Camera 4: Passenger Coach Window View (looking diagonally out across passing tracks & scenery)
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
    } else {
      // Camera 5: Free Drone / Cinematic Fly-By Camera
      const orb = orbitRef.current;
      const flyAngle = heading + orb.yaw + 0.65;
      const droneDist = Math.max(18, orb.distance * 1.45);
      _camTargetPos.set(
        trainRelX + Math.sin(flyAngle) * droneDist,
        trainRelY + 12.5 + Math.sin(orb.pitch) * 14,
        trainRelZ + Math.cos(flyAngle) * droneDist
      );
      _camTargetLook.set(trainRelX - fwdX * 18, trainRelY + 2.4, trainRelZ - fwdZ * 18);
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

    // Subtle speed FOV kick in Cab & Chase views
    if (camera instanceof THREE.PerspectiveCamera) {
      const baseFov = camMode === 1 ? 64 : camMode === 3 ? 52 : 58;
      const targetFov = baseFov + Math.min(8, (phys.speedKmh / 160) * 8);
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
      <hemisphereLight ref={hemiLightRef} args={['#88BBE2', '#566447', 0.9]} />
      <directionalLight
        ref={sunLightRef}
        position={[60, 85, 60]}
        intensity={2.1}
        color="#FFF7E8"
        castShadow={!IS_SOFTWARE_GL}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={10}
        shadow-camera-far={240}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />

      {/* Expansive Indian Countryside Terrain */}
      <mesh ref={groundMeshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.38, 0]} receiveShadow>
        <planeGeometry args={[1600, 1600, 1, 1]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Distant Natural Horizon Hills / Western Ghats Ridge Ring */}
      <mesh ref={horizonRingRef} geometry={horizonGeo} position={[0, -8, 0]}>
        <meshStandardMaterial color="#4A5B56" roughness={0.95} metalness={0.02} side={THREE.BackSide} />
      </mesh>

      {/* Dynamic Rolling Stock, Track Scenery, Stations & Signals */}
      <group ref={worldGroupRef} />
    </>
  );
};

export const TrainScene: React.FC<{ sceneRevision: number }> = ({ sceneRevision }) => {
  const [contextLost, setContextLost] = useState(false);
  const orbitRef = useRef<OrbitOffsetRef>({
    yaw: -0.24,
    pitch: 0.31,
    distance: 21,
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
          toneMappingExposure: 1.1,
        }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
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
