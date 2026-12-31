import type { DrumPadId } from '@sounde/shared';

/**
 * 100% procedural Web Audio API drum synthesizer.
 * Zero external samples — instant load, zero bandwidth, velocity-sensitive.
 */
export class DrumEngine {
  private noiseBuffer: AudioBuffer | null = null;

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 1.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
    return buf;
  }

  play(ctx: AudioContext, destination: AudioNode, padId: DrumPadId, velocity = 0.85): void {
    const vel = Math.min(1, Math.max(0.15, velocity));
    switch (padId) {
      case 'kick':
        this.playKick(ctx, destination, vel);
        break;
      case 'snare':
        this.playSnare(ctx, destination, vel);
        break;
      case 'hihat-closed':
        this.playHiHat(ctx, destination, vel, 0.065);
        break;
      case 'hihat-open':
        this.playHiHat(ctx, destination, vel, 0.36);
        break;
      case 'tom':
        this.playTom(ctx, destination, vel);
        break;
      case 'crash':
        this.playCrash(ctx, destination, vel);
        break;
    }
  }

  private playKick(ctx: AudioContext, dest: AudioNode, vel: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, vel: number): void {
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 0.7;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vel * 0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noise.start(now);
    noise.stop(now + 0.21);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, now);
    body.frequency.exponentialRampToValueAtTime(110, now + 0.09);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(vel * 0.42, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    body.connect(bGain);
    bGain.connect(dest);
    body.start(now);
    body.stop(now + 0.14);
  }

  private playHiHat(ctx: AudioContext, dest: AudioNode, vel: number, duration: number): void {
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  private playTom(ctx: AudioContext, dest: AudioNode, vel: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.72, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  private playCrash(ctx: AudioContext, dest: AudioNode, vel: number): void {
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(dest);
    noise.start(now);
    noise.stop(now + 1.3);
  }
}
