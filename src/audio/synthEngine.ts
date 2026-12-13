import { Platform } from 'react-native';

/**
 * Lightweight Web Audio API ambient synth engine so playback produces real,
 * pleasant musical pads on web without external MP3 CORS failures.
 * Falls back to a no-op on native platforms (where timer-based state still runs).
 */
class AmbientSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private isPlaying = false;
  private currentVolume = 0.72;
  private currentChord: number[] = [220, 261.63, 329.63, 392];

  private ensureContext(): AudioContext | null {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public start(chord: number[], volume: number) {
    this.currentChord = chord;
    this.currentVolume = volume;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.stopOscillators();
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.Q.value = 0.7;
    filter.connect(this.masterGain);

    this.oscillators = chord.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? freq / 2 : freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 4, now);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.25 : 0.14;
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      return osc;
    });

    const targetGain = Math.max(0, Math.min(1, volume)) * 0.12;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.isPlaying = true;
  }

  public pause() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.12);
    this.isPlaying = false;
  }

  public setVolume(volume: number) {
    this.currentVolume = volume;
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const targetGain = Math.max(0, Math.min(1, volume)) * 0.12;
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  public updateChord(chord: number[]) {
    this.currentChord = chord;
    if (this.isPlaying) {
      this.start(chord, this.currentVolume);
    }
  }

  private stopOscillators() {
    this.oscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    });
    this.oscillators = [];
  }

  public dispose() {
    this.stopOscillators();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
    this.isPlaying = false;
  }
}

export const synthEngine = new AmbientSynthEngine();
