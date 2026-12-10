import { LocomotiveSpec } from '../data/rollingStock';
import { TrainPhysicsState } from '../sim/physics';

// 100% Procedural Web Audio API Indian Railways Sound Engine (zero external MP3s)
class IndianRailwaysSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tractionOsc1: OscillatorNode | null = null;
  private tractionOsc2: OscillatorNode | null = null;
  private tractionGain: GainNode | null = null;
  private dieselOsc: OscillatorNode | null = null;
  private dieselSubOsc: OscillatorNode | null = null;
  private dieselFilter: BiquadFilterNode | null = null;
  private dieselGain: GainNode | null = null;
  private hornOscLow: OscillatorNode | null = null;
  private hornOscHigh: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private flangeOsc: OscillatorNode | null = null;
  private flangeGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastClackDistM = 0;
  private lastBpFront = 5.0;
  private lastKavachBeepTime = 0;
  private muted = false;
  private masterVolume = 0.25;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Dynamics soft-limiter before speakers guarantees horns & traction audio never clip
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 12;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.15;
      limiter.connect(ctx.destination);

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume;
      master.connect(limiter);
      this.masterGain = master;

      // White noise buffer for rail-joint clatter, air brake hiss, and sander grit
      const buf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // 1. 3-Phase IGBT Electric Traction Inverter Musical Whine (WAP-7 / WAG-9 / WAG-12B / Vande Bharat)
      const tGain = ctx.createGain();
      tGain.gain.value = 0;
      const tOsc1 = ctx.createOscillator();
      const tOsc2 = ctx.createOscillator();
      tOsc1.type = 'triangle';
      tOsc2.type = 'sine';
      tOsc1.frequency.value = 180;
      tOsc2.frequency.value = 360;
      tOsc1.connect(tGain);
      tOsc2.connect(tGain);
      tGain.connect(master);
      tOsc1.start();
      tOsc2.start();
      this.tractionOsc1 = tOsc1;
      this.tractionOsc2 = tOsc2;
      this.tractionGain = tGain;

      // 2. ALCO / EMD Diesel Engine Low-Pass Chug Synthesizer
      const dGain = ctx.createGain();
      dGain.gain.value = 0;
      const dFilter = ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 190;
      const dOsc = ctx.createOscillator();
      const dSub = ctx.createOscillator();
      dOsc.type = 'sawtooth';
      dSub.type = 'square';
      dOsc.frequency.value = 42;
      dSub.frequency.value = 21;
      dOsc.connect(dFilter);
      dSub.connect(dFilter);
      dFilter.connect(dGain);
      dGain.connect(master);
      dOsc.start();
      dSub.start();
      this.dieselOsc = dOsc;
      this.dieselSubOsc = dSub;
      this.dieselFilter = dFilter;
      this.dieselGain = dGain;

      // 3. Authentic Dual-Tone Indian Railways Air Horn (F#4 ~370Hz + B4 ~494Hz)
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'bandpass';
      hFilter.frequency.value = 720;
      hFilter.Q.value = 1.1;
      const hLow = ctx.createOscillator();
      const hHigh = ctx.createOscillator();
      hLow.type = 'sawtooth';
      hHigh.type = 'sawtooth';
      hLow.frequency.value = 370;
      hHigh.frequency.value = 493.88;
      hLow.connect(hFilter);
      hHigh.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(master);
      hLow.start();
      hHigh.start();
      this.hornOscLow = hLow;
      this.hornOscHigh = hHigh;
      this.hornGain = hGain;

      // 4. Curve Wheel-Flange Squeal
      const fGain = ctx.createGain();
      fGain.gain.value = 0;
      const fOsc = ctx.createOscillator();
      fOsc.type = 'sine';
      fOsc.frequency.value = 2650;
      fOsc.connect(fGain);
      fGain.connect(master);
      fOsc.start();
      this.flangeOsc = fOsc;
      this.flangeGain = fGain;

      this.initialized = true;
    } catch {
      // Ignore Web Audio restriction errors before user gesture
    }
  }

  public setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    if (Math.abs(this.masterVolume - clamped) < 0.002) return;
    this.masterVolume = clamped;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return this.masterVolume;
  }

  public playAirBrakeHiss(intensity = 0.5): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2800;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(Math.min(0.32, intensity * 0.3), now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.58);
  }

  public playRailJointClack(speedKmh: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Double "tuk-tuk" for front and rear wheelsets of a bogie crossing a 13m rail joint
    for (const offset of [0, Math.max(0.055, 0.14 - speedKmh * 0.0006)]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320 + Math.min(400, speedKmh * 2.5);
      filter.Q.value = 2.4;
      const gain = this.ctx.createGain();
      const vol = Math.min(0.28, 0.05 + speedKmh * 0.0018);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(vol, now + offset + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now + offset);
      src.stop(now + offset + 0.065);
    }
  }

  public playClickTone(freq = 540, dur = 0.06): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  public update(state: TrainPhysicsState, loco: LocomotiveSpec, paused: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (paused || this.muted) {
      this.tractionGain?.gain.setTargetAtTime(0, now, 0.08);
      this.dieselGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.05);
      this.flangeGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const speedKmh = state.speedKmh;
    const isElectric = loco.propulsion === 'electric' || loco.propulsion === 'emu';

    // 1. Traction Motor / IGBT Whine vs Diesel Engine Chug
    if (isElectric) {
      this.dieselGain?.gain.setTargetAtTime(0, now, 0.1);
      const powered = state.pantographHeight > 0.85 && state.vcbClosed && !state.inNeutralSection;
      const effort = Math.min(1, (Math.abs(state.tractiveEffortKn) + state.brakingForceKn * 0.35) / 280);
      // Musical stepped IGBT inverter sweep up to 85 km/h
      const stepFreq = 160 + Math.floor(speedKmh / 14) * 58 + (speedKmh % 14) * 6.5;
      this.tractionOsc1?.frequency.setTargetAtTime(stepFreq, now, 0.06);
      this.tractionOsc2?.frequency.setTargetAtTime(stepFreq * 1.498, now, 0.06);
      const targetVol = powered && (speedKmh > 0.5 || effort > 0.05) ? 0.04 + effort * 0.12 : 0;
      this.tractionGain?.gain.setTargetAtTime(targetVol, now, 0.08);
    } else {
      this.tractionGain?.gain.setTargetAtTime(0, now, 0.1);
      const rpmNorm = Math.max(0, (state.dieselRpm - 315) / 735);
      const baseFreq = loco.soundProfile === 'alco_diesel' ? 36 + rpmNorm * 64 : 44 + rpmNorm * 58;
      this.dieselOsc?.frequency.setTargetAtTime(baseFreq, now, 0.08);
      this.dieselSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);
      this.dieselFilter?.frequency.setTargetAtTime(140 + rpmNorm * 420, now, 0.08);
      this.dieselGain?.gain.setTargetAtTime(0.08 + rpmNorm * 0.16, now, 0.1);
    }

    // 2. Dual-Tone Indian Railways Air Horn (balanced gain prevents clipping)
    const hornTarget = state.hornActive ? 0.26 : 0;
    this.hornGain?.gain.setTargetAtTime(hornTarget, now, 0.03);

    // 3. Rhythmic Broad-Gauge Rail-Joint Clatter every 13m of travel
    if (speedKmh > 3 && Math.abs(state.distanceM - this.lastClackDistM) >= 13.0) {
      this.lastClackDistM = state.distanceM;
      this.playRailJointClack(speedKmh);
    }

    // 4. Curve Wheel-Flange Squeal on tight curves
    const curveIntensity = Math.max(0, Math.abs(state.curvature) * 1800 - 0.55) * Math.min(1, speedKmh / 45);
    this.flangeGain?.gain.setTargetAtTime(Math.min(0.065, curveIntensity * 0.045), now, 0.12);
    if (this.flangeOsc) {
      this.flangeOsc.frequency.setTargetAtTime(2480 + Math.sin(now * 5) * 110, now, 0.1);
    }

    // 5. Twin-Pipe Air Brake Hiss on rapid BP drop
    if (this.lastBpFront - state.brakePipeFrontKgCm2 > 0.14) {
      this.playAirBrakeHiss(Math.min(1, (this.lastBpFront - state.brakePipeFrontKgCm2) * 2.5));
      this.lastBpFront = state.brakePipeFrontKgCm2;
    } else if (state.brakePipeFrontKgCm2 > this.lastBpFront + 0.1) {
      this.lastBpFront = state.brakePipeFrontKgCm2;
    }

    // 6. Kavach ATP Alert Chime
    if (
      (state.kavachState === 'OVERSPEED' ||
        state.kavachState === 'BRAKE_INTERVENTION' ||
        state.kavachState === 'SPAD_TRIP') &&
      now - this.lastKavachBeepTime > 0.7
    ) {
      this.lastKavachBeepTime = now;
      this.playClickTone(state.kavachState === 'SPAD_TRIP' ? 980 : 760, 0.12);
    }
  }
}

export const soundEngine = new IndianRailwaysSoundEngine();
