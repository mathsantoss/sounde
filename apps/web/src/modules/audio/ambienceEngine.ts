export type AmbienceType = 'none' | 'rain' | 'wind' | 'ocean' | 'vinyl' | 'cosmos';

interface ActiveAmbience {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  gain: GainNode;
  type: Exclude<AmbienceType, 'none'>;
}

/**
 * Decoupled procedural background ambience generator.
 * Zero external audio files — supports rain, wind, ocean, vinyl, and cosmos.
 */
export class AmbienceEngine {
  private active: ActiveAmbience | null = null;

  set(ctx: AudioContext, destination: AudioNode, type: AmbienceType, volume = 0.14): void {
    if (type === 'none') {
      this.stop(ctx);
      return;
    }
    if (this.active && this.active.type === type) {
      this.active.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.25);
      return;
    }
    this.stop(ctx);

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.65);
    gain.connect(destination);

    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];

    if (type === 'cosmos') {
      this.buildCosmosPad(ctx, gain, now, sources, nodes);
    } else {
      this.buildNoiseTexture(ctx, type, gain, now, sources, nodes);
    }

    this.active = { sources, nodes, gain, type };
  }

  private buildCosmosPad(
    ctx: AudioContext,
    gain: GainNode,
    now: number,
    sources: AudioScheduledSourceNode[],
    nodes: AudioNode[],
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 2.4;
    filter.connect(gain);
    nodes.push(filter);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 280;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    sources.push(lfo);
    nodes.push(lfoGain);

    const freqs = [65.41, 98.0, 130.81, 196.0];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freqs[i];
      osc.detune.value = (i - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 0.34 : 0.16;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      sources.push(osc);
      nodes.push(g);
    }
  }

  private buildNoiseTexture(
    ctx: AudioContext,
    type: 'rain' | 'wind' | 'ocean' | 'vinyl',
    gain: GainNode,
    now: number,
    sources: AudioScheduledSourceNode[],
    nodes: AudioNode[],
  ): void {
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'ocean') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.8;
        } else if (type === 'vinyl') {
          b0 = 0.99 * b0 + white * 0.015;
          const crackle = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.85 : 0;
          data[i] = b0 * 0.5 + crackle;
        } else {
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.08) * 0.8;
        }
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (type === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1900;
      filter.Q.value = 0.42;
    } else if (type === 'wind' || type === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.value = type === 'wind' ? 420 : 340;
      filter.Q.value = type === 'wind' ? 1.6 : 0.9;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = type === 'wind' ? 0.14 : 0.11;
      lfoGain.gain.value = type === 'wind' ? 240 : 210;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      sources.push(lfo);
      nodes.push(lfoGain);
    } else {
      filter.type = 'highpass';
      filter.frequency.value = 750;
      filter.Q.value = 0.5;
    }

    source.connect(filter);
    filter.connect(gain);
    source.start(now);
    sources.push(source);
    nodes.push(filter);
  }

  stop(ctx: AudioContext | null): void {
    if (!this.active || !ctx) return;
    const prev = this.active;
    this.active = null;
    const now = ctx.currentTime;
    prev.gain.gain.cancelScheduledValues(now);
    prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
    prev.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    window.setTimeout(() => {
      for (const s of prev.sources) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // already stopped
        }
      }
      for (const n of prev.nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      prev.gain.disconnect();
    }, 420);
  }
}
