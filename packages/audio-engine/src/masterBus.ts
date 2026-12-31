/**
 * Studio-grade Master Bus module:
 * - 3-Band Parametric EQ (Low-Shelf 200Hz, Peaking Mid 1.4kHz, High-Shelf 6kHz)
 * - Brickwall Master Limiter (-0.5 dB ceiling, ratio 20:1, attack 1ms) so
 *   mobile makeup boost (up to 3.0x) never clips harshly.
 */
export class MasterBus {
  readonly lowShelf: BiquadFilterNode;
  readonly midPeak: BiquadFilterNode;
  readonly highShelf: BiquadFilterNode;
  readonly limiter: DynamicsCompressorNode;

  readonly input: AudioNode;
  readonly output: AudioNode;

  constructor(ctx: AudioContext) {
    this.lowShelf = ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';
    this.lowShelf.frequency.value = 200;
    this.lowShelf.gain.value = 0;

    this.midPeak = ctx.createBiquadFilter();
    this.midPeak.type = 'peaking';
    this.midPeak.frequency.value = 1400;
    this.midPeak.Q.value = 1.0;
    this.midPeak.gain.value = 0;

    this.highShelf = ctx.createBiquadFilter();
    this.highShelf.type = 'highshelf';
    this.highShelf.frequency.value = 6000;
    this.highShelf.gain.value = 0;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -0.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.05;

    this.lowShelf.connect(this.midPeak);
    this.midPeak.connect(this.highShelf);
    this.highShelf.connect(this.limiter);

    this.input = this.lowShelf;
    this.output = this.limiter;
  }

  setEq(ctx: AudioContext, lowDb: number, midDb: number, highDb: number): void {
    const now = ctx.currentTime;
    const clamp = (v: number) => Math.max(-12, Math.min(12, v));
    this.lowShelf.gain.setTargetAtTime(clamp(lowDb), now, 0.03);
    this.midPeak.gain.setTargetAtTime(clamp(midDb), now, 0.03);
    this.highShelf.gain.setTargetAtTime(clamp(highDb), now, 0.03);
  }
}
