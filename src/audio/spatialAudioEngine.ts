import { Platform } from 'react-native';
import { EqualizerPreset, EqualizerSettings, SpatialAudioPreset, SpatialAudioSettings } from '../types/music';
import {
  configureNativeEqualizer,
  configureNativeSpatialAudio,
  getNativeSpatialAudioStatus,
} from '../../modules/viya-potoken';

export const EQ_BANDS = [
  { hz: 60, label: '60 Hz' },
  { hz: 230, label: '230 Hz' },
  { hz: 910, label: '910 Hz' },
  { hz: 3600, label: '3.6 kHz' },
  { hz: 14000, label: '14 kHz' },
] as const;

export const EQ_PRESETS: Record<
  Exclude<EqualizerPreset, 'custom'>,
  { label: string; preampDb: number; bandsDb: [number, number, number, number, number] }
> = {
  flat: { label: 'Flat', preampDb: 0, bandsDb: [0, 0, 0, 0, 0] },
  'bass-boost': { label: 'Bass Boost', preampDb: -1.5, bandsDb: [6, 4, 0, -1, 0] },
  'treble-boost': { label: 'Treble Boost', preampDb: -1, bandsDb: [-1, 0, 1, 4.5, 6] },
  vocal: { label: 'Vocal', preampDb: -0.5, bandsDb: [-2, 1.5, 4.5, 3, -1] },
  rock: { label: 'Rock', preampDb: -1.5, bandsDb: [4.5, 2, -1.5, 3, 4.5] },
  pop: { label: 'Pop', preampDb: -1, bandsDb: [-1, 2.5, 4, 2.5, -1] },
  electronic: { label: 'Electronic', preampDb: -2, bandsDb: [5.5, 3, -1, 2.5, 5] },
};

export const SPATIAL_PRESETS: Record<
  SpatialAudioPreset,
  Pick<SpatialAudioSettings, 'width' | 'height' | 'roomSize' | 'bass'> & {
    label: string;
    description: string;
  }
> = {
  music: {
    label: 'Music',
    description: 'Balanced 3D stage with crisp centered vocals',
    width: 0.72,
    height: 0.58,
    roomSize: 0.32,
    bass: 0.55,
  },
  cinema: {
    label: 'Cinema',
    description: 'Wide surround field & deep sub-bass immersion',
    width: 0.92,
    height: 0.80,
    roomSize: 0.55,
    bass: 0.75,
  },
  concert: {
    label: 'Concert',
    description: 'Expansive hall reflections & overhead air',
    width: 0.86,
    height: 0.74,
    roomSize: 0.68,
    bass: 0.60,
  },
  vocal: {
    label: 'Vocal',
    description: 'Intimate studio focus with minimal room tail',
    width: 0.48,
    height: 0.38,
    roomSize: 0.16,
    bass: 0.42,
  },
};

export interface SpatialAudioRuntimeStatus {
  outputDevice: 'headphones' | 'speaker' | 'unknown';
  bypassedForSpeaker: boolean;
  engineMode: 'web-audio-hrtf' | 'android-native-dsp' | 'bypass';
}

const DEFAULT_SETTINGS: SpatialAudioSettings = {
  enabled: false,
  abBypass: false,
  preset: 'music',
  width: 0.72,
  height: 0.58,
  roomSize: 0.32,
  bass: 0.55,
};

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Converts azimuth (deg, +right / -left) and elevation (deg, +up) to Web Audio
 * PannerNode Cartesian coordinates (x: right, y: up, z: -forward).
 */
function sphericalToCartesian(azimuthDeg: number, elevationDeg: number, radius = 2.0) {
  const az = degToRad(azimuthDeg);
  const el = degToRad(elevationDeg);
  const cosEl = Math.cos(el);
  return {
    x: radius * cosEl * Math.sin(az),
    y: radius * Math.sin(el),
    z: -radius * cosEl * Math.cos(az),
  };
}

function buildRoomImpulseResponse(ctx: AudioContext, durationSec = 0.65, decay = 3.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const left = impulse.getChannelData(0);
  const right = impulse.getChannelData(1);

  // Deterministic pseudo-random diffuse tail with pre-delayed early-reflection envelope
  let seed = 0x13579bdf;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  const preDelaySamples = Math.floor(sampleRate * 0.012);
  for (let i = 0; i < length; i++) {
    if (i < preDelaySamples) {
      left[i] = 0;
      right[i] = 0;
      continue;
    }
    const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
    const env = Math.pow(1 - t, decay) * Math.min(1, (i - preDelaySamples) / (sampleRate * 0.015));
    left[i] = nextRand() * env * 0.45;
    right[i] = nextRand() * env * 0.45;
  }
  return impulse;
}

class SpatialAudioEngine {
  private settings: SpatialAudioSettings = { ...DEFAULT_SETTINGS };
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private attachedEl: HTMLAudioElement | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private widthGain: GainNode | null = null;
  private heightGain: GainNode | null = null;
  private roomGain: GainNode | null = null;
  private bassGain: GainNode | null = null;
  private makeupGain: GainNode | null = null;
  private preampNode: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private eqSettings: EqualizerSettings = {
    enabled: false,
    preset: 'flat',
    preampDb: 0,
    bandsDb: [0, 0, 0, 0, 0],
  };
  private corsBlocked = false;

  public getSettings(): SpatialAudioSettings {
    return { ...this.settings };
  }

  public async getStatus(): Promise<SpatialAudioRuntimeStatus> {
    if (Platform.OS === 'android') {
      const nativeStatus = await getNativeSpatialAudioStatus();
      if (nativeStatus) {
        return {
          outputDevice: nativeStatus.isHeadphones ? 'headphones' : 'speaker',
          bypassedForSpeaker: nativeStatus.bypassedForSpeaker,
          engineMode: nativeStatus.bypassedForSpeaker ? 'bypass' : 'android-native-dsp',
        };
      }
      return { outputDevice: 'unknown', bypassedForSpeaker: false, engineMode: 'android-native-dsp' };
    }
    return {
      outputDevice: 'headphones',
      bypassedForSpeaker: false,
      engineMode: this.ctx && !this.corsBlocked ? 'web-audio-hrtf' : 'bypass',
    };
  }

  /**
   * Attaches the Web Audio 5-stage 3D Spatial Audio DSP graph to an HTMLAudioElement.
   * Safe if called multiple times; skips if CORS prevents media element capture.
   */
  public attachAudioElement(el: HTMLAudioElement) {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (this.attachedEl === el && this.ctx) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      el.crossOrigin = 'anonymous';
      const ctx = this.ctx || new AudioCtx();
      this.ctx = ctx;
      this.attachedEl = el;

      const source = ctx.createMediaElementSource(el);
      this.sourceNode = source;

      // 0. 5-Band Parametric Equalizer + Preamp (feeds both dry & spatial paths)
      const preampNode = ctx.createGain();
      this.preampNode = preampNode;
      source.connect(preampNode);

      let eqHead: AudioNode = preampNode;
      this.eqFilters = EQ_BANDS.map((band, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = band.hz;
        filter.Q.value = 1.1;
        filter.gain.value = 0;
        eqHead.connect(filter);
        eqHead = filter;
        return filter;
      });

      // Crossfade dry vs wet for click-free on/off & A/B comparison
      const dryGain = ctx.createGain();
      const wetGain = ctx.createGain();
      this.dryGain = dryGain;
      this.wetGain = wetGain;

      // 1. Bass Management (<120 Hz centered & unspatialized)
      const bassLowpass = ctx.createBiquadFilter();
      bassLowpass.type = 'lowpass';
      bassLowpass.frequency.value = 120;
      bassLowpass.Q.value = 0.707;

      const bassGain = ctx.createGain();
      this.bassGain = bassGain;

      const spatialHighpass = ctx.createBiquadFilter();
      spatialHighpass.type = 'highpass';
      spatialHighpass.frequency.value = 120;
      spatialHighpass.Q.value = 0.707;

      eqHead.connect(bassLowpass);
      bassLowpass.connect(bassGain);

      eqHead.connect(spatialHighpass);

      // 2. Mid/Side Upmix Splitter
      const splitter = ctx.createChannelSplitter(2);
      spatialHighpass.connect(splitter);

      const midSum = ctx.createGain();
      midSum.gain.value = 0.5;
      const sideDiff = ctx.createGain();
      sideDiff.gain.value = 0.5;
      const invertR = ctx.createGain();
      invertR.gain.value = -1;

      splitter.connect(midSum, 0);
      splitter.connect(midSum, 1);

      splitter.connect(sideDiff, 0);
      splitter.connect(invertR, 1);
      invertR.connect(sideDiff);

      // Center vocal channel (250 Hz - 4 kHz bandpass on Mid)
      const centerBp = ctx.createBiquadFilter();
      centerBp.type = 'bandpass';
      centerBp.frequency.value = 1100;
      centerBp.Q.value = 0.65;
      midSum.connect(centerBp);

      const centerPanner = this.createHrtfPanner(ctx, 0, 0);
      const centerGain = ctx.createGain();
      centerGain.gain.value = 0.55;
      centerBp.connect(centerGain);
      centerGain.connect(centerPanner);

      // Front L/R (±30° azimuth, 0° elevation)
      const frontLPanner = this.createHrtfPanner(ctx, -30, 0);
      const frontRPanner = this.createHrtfPanner(ctx, 30, 0);
      const frontGain = ctx.createGain();
      frontGain.gain.value = 0.85;
      splitter.connect(frontGain, 0);
      frontGain.connect(frontLPanner);

      const frontRGain = ctx.createGain();
      frontRGain.gain.value = 0.85;
      splitter.connect(frontRGain, 1);
      frontRGain.connect(frontRPanner);

      // Surround L/R (±110° azimuth, Haas decorrelation delays 12ms / 18ms, bandpass)
      const widthGain = ctx.createGain();
      this.widthGain = widthGain;
      sideDiff.connect(widthGain);

      const surrLDelay = ctx.createDelay(0.05);
      surrLDelay.delayTime.value = 0.012;
      const surrRDelay = ctx.createDelay(0.05);
      surrRDelay.delayTime.value = 0.018;

      const surrInvert = ctx.createGain();
      surrInvert.gain.value = -1;

      const surrLPanner = this.createHrtfPanner(ctx, -110, 0);
      const surrRPanner = this.createHrtfPanner(ctx, 110, 0);

      widthGain.connect(surrLDelay);
      surrLDelay.connect(surrLPanner);

      widthGain.connect(surrInvert);
      surrInvert.connect(surrRDelay);
      surrRDelay.connect(surrRPanner);

      // Height L/R (±45° azimuth, +45° elevation, 1.2kHz highpass, 7ms / 11ms delay)
      const heightHp = ctx.createBiquadFilter();
      heightHp.type = 'highpass';
      heightHp.frequency.value = 1200;
      const heightGain = ctx.createGain();
      this.heightGain = heightGain;
      sideDiff.connect(heightHp);
      heightHp.connect(heightGain);

      const heightLDelay = ctx.createDelay(0.05);
      heightLDelay.delayTime.value = 0.007;
      const heightRDelay = ctx.createDelay(0.05);
      heightRDelay.delayTime.value = 0.011;
      const heightLPanner = this.createHrtfPanner(ctx, -45, 45);
      const heightRPanner = this.createHrtfPanner(ctx, 45, 45);

      heightGain.connect(heightLDelay);
      heightLDelay.connect(heightLPanner);
      heightGain.connect(heightRDelay);
      heightRDelay.connect(heightRPanner);

      // Spatial bus
      const spatialBus = ctx.createGain();
      centerPanner.connect(spatialBus);
      frontLPanner.connect(spatialBus);
      frontRPanner.connect(spatialBus);
      surrLPanner.connect(spatialBus);
      surrRPanner.connect(spatialBus);
      heightLPanner.connect(spatialBus);
      heightRPanner.connect(spatialBus);

      // 3. Room Simulation (early reflections + subtle convolution reverb)
      const convolver = ctx.createConvolver();
      convolver.buffer = buildRoomImpulseResponse(ctx);
      const roomGain = ctx.createGain();
      this.roomGain = roomGain;
      spatialBus.connect(convolver);
      convolver.connect(roomGain);

      // 4. Output Stage: Presence EQ + Loudness Compensation + Brickwall Limiter
      const airShelf = ctx.createBiquadFilter();
      airShelf.type = 'highshelf';
      airShelf.frequency.value = 9500;
      airShelf.gain.value = 1.6;

      const makeupGain = ctx.createGain();
      this.makeupGain = makeupGain;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 2.0;
      limiter.ratio.value = 20.0;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.05;

      spatialBus.connect(airShelf);
      roomGain.connect(airShelf);
      bassGain.connect(airShelf);

      airShelf.connect(makeupGain);
      makeupGain.connect(limiter);
      limiter.connect(wetGain);

      // Dry path (post-EQ)
      eqHead.connect(dryGain);

      dryGain.connect(ctx.destination);
      wetGain.connect(ctx.destination);

      this.applyWebParameters();
      this.applyWebEqualizer();
    } catch {
      this.corsBlocked = true;
    }
  }

  private createHrtfPanner(ctx: AudioContext, azimuthDeg: number, elevationDeg: number): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1;
    panner.rolloffFactor = 0;
    const { x, y, z } = sphericalToCartesian(azimuthDeg, elevationDeg, 2.0);
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    return panner;
  }

  public resumeContextIfNeeded() {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public updateSettings(next: SpatialAudioSettings) {
    this.settings = { ...next };
    if (Platform.OS === 'web') {
      this.applyWebParameters();
    } else if (Platform.OS === 'android') {
      void configureNativeSpatialAudio(this.settings);
    }
  }

  public updateEqualizer(next: EqualizerSettings) {
    this.eqSettings = { ...next };
    if (Platform.OS === 'web') {
      this.applyWebEqualizer();
    } else if (Platform.OS === 'android') {
      void configureNativeEqualizer({
        enabled: next.enabled,
        preampDb: next.preampDb,
        bandsDb: [...next.bandsDb],
      });
    }
  }

  private applyWebEqualizer() {
    if (!this.ctx || !this.preampNode || !this.eqFilters.length) return;
    const now = this.ctx.currentTime;
    const tau = 0.03;
    const active = this.eqSettings.enabled;
    const preampLinear = active ? Math.pow(10, this.eqSettings.preampDb / 20) : 1;
    this.preampNode.gain.setTargetAtTime(preampLinear, now, tau);
    this.eqFilters.forEach((filter, idx) => {
      const db = active ? (this.eqSettings.bandsDb[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(db, now, tau);
    });
  }

  private applyWebParameters() {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    const tau = 0.045; // ~135ms smooth crossfade, zero clicks

    const active = this.settings.enabled && !this.settings.abBypass;
    this.wetGain.gain.setTargetAtTime(active ? 1.0 : 0.0, now, tau);
    this.dryGain.gain.setTargetAtTime(active ? 0.0 : 1.0, now, tau);

    if (this.widthGain) {
      this.widthGain.gain.setTargetAtTime(0.35 + this.settings.width * 1.15, now, tau);
    }
    if (this.heightGain) {
      this.heightGain.gain.setTargetAtTime(0.20 + this.settings.height * 0.90, now, tau);
    }
    if (this.roomGain) {
      this.roomGain.gain.setTargetAtTime(this.settings.roomSize * 0.48, now, tau);
    }
    if (this.bassGain) {
      this.bassGain.gain.setTargetAtTime(0.75 + this.settings.bass * 0.70, now, tau);
    }
    if (this.makeupGain) {
      // Match perceived loudness to dry signal for fair A/B comparison
      const comp = 0.92 / (1 + this.settings.roomSize * 0.14 + this.settings.bass * 0.08);
      this.makeupGain.gain.setTargetAtTime(comp, now, tau);
    }
  }
}

export const spatialAudioEngine = new SpatialAudioEngine();
