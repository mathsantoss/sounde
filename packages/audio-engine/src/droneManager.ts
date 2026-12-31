import type { StringConfig } from '@sounde/shared';

interface DroneVoice {
  oscillators: OscillatorNode[];
  gains: GainNode[];
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
  output: GainNode;
}

/**
 * Manages continuous sustained drone voices synchronized with active strings.
 */
export class DroneManager {
  private voices = new Map<string, DroneVoice>();

  sync(
    ctx: AudioContext,
    input: AudioNode,
    strings: StringConfig[],
    pitchFactor: number,
  ): void {
    const anySolo = strings.some((s) => s.solo);
    const activeIds = new Set<string>();

    for (const s of strings) {
      const audible = s.sustain && !s.muted && (!anySolo || s.solo);
      if (!audible) continue;
      activeIds.add(s.id);

      const existing = this.voices.get(s.id);
      if (existing) {
        this.updateVoice(ctx, existing, s, pitchFactor);
      } else {
        this.voices.set(s.id, this.createVoice(ctx, input, s, pitchFactor));
      }
    }

    for (const [id, voice] of this.voices.entries()) {
      if (!activeIds.has(id)) {
        this.disposeVoice(ctx, voice);
        this.voices.delete(id);
      }
    }
  }

  private createVoice(
    ctx: AudioContext,
    input: AudioNode,
    s: StringConfig,
    pitchFactor: number,
  ): DroneVoice {
    const now = ctx.currentTime;
    const freq = Math.min(20000, Math.max(20, s.frequency * pitchFactor));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(18000, Math.max(160, freq * (2 + (1 - s.damping) * 8)));

    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, now);
    output.gain.linearRampToValueAtTime(s.volume * 0.22, now + 0.35);

    const panner = ctx.createStereoPanner();
    panner.pan.value = s.pan;

    const osc1 = ctx.createOscillator();
    osc1.type =
      s.waveform === 'karplus' || s.waveform === 'harmonic'
        ? 'sine'
        : (s.waveform as OscillatorType);
    osc1.frequency.value = freq;

    const gain1 = ctx.createGain();
    gain1.gain.value = 0.85;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = Math.min(ctx.sampleRate / 2.2, freq * 2);
    osc2.detune.value = 3;

    const gain2 = ctx.createGain();
    gain2.gain.value = s.harmonics * 0.28;

    osc1.connect(gain1);
    gain1.connect(filter);
    osc2.connect(gain2);
    gain2.connect(filter);
    filter.connect(output);
    output.connect(panner);
    panner.connect(input);

    osc1.start(now);
    osc2.start(now);

    return { oscillators: [osc1, osc2], gains: [gain1, gain2], filter, panner, output };
  }

  private updateVoice(
    ctx: AudioContext,
    voice: DroneVoice,
    s: StringConfig,
    pitchFactor: number,
  ): void {
    const now = ctx.currentTime;
    const freq = Math.min(20000, Math.max(20, s.frequency * pitchFactor));
    const type: OscillatorType =
      s.waveform === 'karplus' || s.waveform === 'harmonic'
        ? 'sine'
        : (s.waveform as OscillatorType);
    if (voice.oscillators[0].type !== type) {
      voice.oscillators[0].type = type;
    }
    voice.oscillators[0].frequency.setTargetAtTime(freq, now, 0.04);
    voice.oscillators[1].frequency.setTargetAtTime(Math.min(ctx.sampleRate / 2.2, freq * 2), now, 0.04);
    voice.gains[1].gain.setTargetAtTime(s.harmonics * 0.28, now, 0.04);
    voice.filter.frequency.setTargetAtTime(
      Math.min(18000, Math.max(160, freq * (2 + (1 - s.damping) * 8))),
      now,
      0.04,
    );
    voice.output.gain.setTargetAtTime(s.volume * 0.22, now, 0.06);
    voice.panner.pan.setTargetAtTime(s.pan, now, 0.04);
  }

  private disposeVoice(ctx: AudioContext, voice: DroneVoice): void {
    const now = ctx.currentTime;
    voice.output.gain.cancelScheduledValues(now);
    voice.output.gain.setValueAtTime(Math.max(0.0001, voice.output.gain.value), now);
    voice.output.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    window.setTimeout(() => {
      for (const osc of voice.oscillators) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }
      voice.output.disconnect();
      voice.panner.disconnect();
      voice.filter.disconnect();
    }, 240);
  }

  stopAll(ctx: AudioContext | null): void {
    if (!ctx) {
      this.voices.clear();
      return;
    }
    for (const voice of this.voices.values()) {
      this.disposeVoice(ctx, voice);
    }
    this.voices.clear();
  }
}
