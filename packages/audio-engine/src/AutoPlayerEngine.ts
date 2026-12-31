import type { AutoAudioTrack, AutoTrackStep } from '@sounde/shared';
import { sharedAudioEngine } from './AudioEngine.js';

export interface AutoPlayerCallbacks {
  onStep: (step: AutoTrackStep, track: AutoAudioTrack) => void;
  onProgress: (beat: number) => void;
}

/**
 * Decoupled scheduler for built-in generative ambient audio tracks.
 * Triggers Web Audio notes and notifies the visual layer so neon strings
 * vibrate automatically in sync with the soundtrack.
 */
export class AutoPlayerEngine {
  private track: AutoAudioTrack | null = null;
  private playing = false;
  private loop = true;
  private volume = 0.62;
  private speed = 1.0;
  private timerId: number | null = null;
  private lastTickTime = 0;
  private lastProgressEmit = 0;
  private currentBeat = 0;
  private callbacks: AutoPlayerCallbacks;

  constructor(callbacks: AutoPlayerCallbacks) {
    this.callbacks = callbacks;
  }

  start(
    track: AutoAudioTrack,
    opts?: { volume?: number; speed?: number; loop?: boolean },
  ): void {
    this.stop();
    this.track = track;
    if (opts?.volume !== undefined) this.volume = opts.volume;
    if (opts?.speed !== undefined) this.speed = opts.speed;
    if (opts?.loop !== undefined) this.loop = opts.loop;
    this.playing = true;
    this.currentBeat = 0;
    this.lastTickTime = performance.now();

    // Play beat 0 immediately for snappy feedback
    this.triggerRange(0, 0.01, track);

    this.timerId = window.setInterval(() => this.tick(), 30);
  }

  stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.callbacks.onProgress(0);
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  setSpeed(speed: number): void {
    this.speed = Math.min(2.0, Math.max(0.5, speed));
  }

  setLoop(loop: boolean): void {
    this.loop = loop;
  }

  seek(progress: number): void {
    if (!this.track) return;
    const clamped = Math.max(0, Math.min(0.999, progress));
    this.currentBeat = clamped * this.track.loopBeats;
    this.lastTickTime = performance.now();
    this.callbacks.onProgress(clamped);
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private tick(): void {
    if (!this.playing || !this.track) return;
    const now = performance.now();
    const dtSec = Math.min(0.2, Math.max(0, (now - this.lastTickTime) / 1000));
    this.lastTickTime = now;

    const beatsPerSec = (this.track.bpm * this.speed) / 60;
    const prevBeat = this.currentBeat;
    let nextBeat = prevBeat + dtSec * beatsPerSec;

    if (nextBeat >= this.track.loopBeats) {
      this.triggerRange(prevBeat, this.track.loopBeats, this.track);
      if (!this.loop) {
        this.stop();
        return;
      }
      nextBeat = nextBeat % this.track.loopBeats;
      this.triggerRange(0, nextBeat, this.track);
    } else {
      this.triggerRange(prevBeat, nextBeat, this.track);
    }

    this.currentBeat = nextBeat;
    // Throttle React progress bar updates to ~10 Hz to avoid unnecessary re-renders
    if (now - this.lastProgressEmit > 100) {
      this.lastProgressEmit = now;
      this.callbacks.onProgress(nextBeat / this.track.loopBeats);
    }
  }

  private triggerRange(start: number, end: number, track: AutoAudioTrack): void {
    for (const step of track.steps) {
      if (step.beat >= start && step.beat < end) {
        sharedAudioEngine.playAutoNote({
          frequency: step.frequency,
          velocity: step.velocity,
          duration: step.duration,
          waveform: step.waveform,
          pan: step.pan,
          volume: this.volume,
          referencePitch: track.referencePitch,
        });
        this.callbacks.onStep(step, track);
      }
    }
  }
}
