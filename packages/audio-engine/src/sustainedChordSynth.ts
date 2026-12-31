export type GestureTimbre =
  | 'warm-pad'
  | 'rhodes'
  | 'soft-organ'
  | 'bright-pad'
  | 'glass-chime'
  | 'choir-pad'
  | 'guitar-pad';

export interface GestureTimbreOption {
  id: GestureTimbre;
  label: string;
  description: string;
}

export const GESTURE_TIMBRE_OPTIONS: GestureTimbreOption[] = [
  { id: 'warm-pad', label: 'Warm Pad', description: 'Pad quente contínuo estilo synth vocal' },
  { id: 'rhodes', label: 'Rhodes', description: 'Piano elétrico suave e aveludado' },
  { id: 'soft-organ', label: 'Soft Organ', description: 'Órgão harmônico sustentado' },
  { id: 'bright-pad', label: 'Bright Pad', description: 'Synth aberto responsivo ao tilt' },
  { id: 'glass-chime', label: 'Glass Chime', description: 'Timbre cristalino etéreo com harmônicos altos' },
  { id: 'choir-pad', label: 'Choir Pad', description: 'Pad vocal aveludado estilo coral' },
  { id: 'guitar-pad', label: 'Guitar Swell', description: 'Guitarra ambiente com corpo quente e swell' },
];

export interface SustainedChordOptions {
  frequencies: number[];
  bassFrequency: number | null;
  timbre: GestureTimbre;
  volume: number;
  filterCutoff: number;
  attackSec?: number;
  releaseSec?: number;
}

interface ActiveVoice {
  key: string;
  frequency: number;
  isBass: boolean;
  oscillators: OscillatorNode[];
  gains: GainNode[];
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
  output: GainNode;
  disposing: boolean;
}

export interface FrequencyDiff {
  keep: number[];
  add: number[];
  remove: number[];
}

/**
 * Pure helper to compare currently sounding frequencies against target chord
 * frequencies (within a tiny tolerance) so common tones stay alive seamlessly
 * during chord transitions (e.g. F -> Dm keeps F and A).
 */
export function diffChordFrequencies(
  currentFreqs: number[],
  nextFreqs: number[],
  toleranceHz = 0.75,
): FrequencyDiff {
  const keep: number[] = [];
  const add: number[] = [];
  const matchedCurrent = new Set<number>();

  for (const next of nextFreqs) {
    const idx = currentFreqs.findIndex(
      (cur, i) => !matchedCurrent.has(i) && Math.abs(cur - next) <= toleranceHz,
    );
    if (idx !== -1) {
      matchedCurrent.add(idx);
      keep.push(currentFreqs[idx]);
    } else {
      add.push(next);
    }
  }

  const remove = currentFreqs.filter((_, i) => !matchedCurrent.has(i));
  return { keep, add, remove };
}

function voiceKey(freq: number, isBass: boolean): string {
  return `${isBass ? 'b' : 'c'}:${Math.round(freq * 10)}`;
}

/**
 * Continuous polyphonic gesture synthesizer with:
 * - Infinite sustain while held (no 2.8s drop-off)
 * - Smooth attack/release crossfades between chords
 * - Common-tone preservation for musical legato transitions
 * - Dedicated continuous sub-bass voice
 * - Real-time 60fps volume & filter cutoff modulation
 */
export class SustainedChordSynth {
  private voices = new Map<string, ActiveVoice>();
  private currentTimbre: GestureTimbre = 'warm-pad';
  private masterVolume = 0.7;
  private masterCutoff = 4200;

  getActiveCount(): number {
    return this.voices.size;
  }

  setChord(ctx: AudioContext, input: AudioNode, opts: SustainedChordOptions): void {
    const attackSec = opts.attackSec ?? 0.095;
    const releaseSec = opts.releaseSec ?? 0.42;
    this.masterVolume = Math.max(0.01, Math.min(1, opts.volume));
    this.masterCutoff = Math.max(250, Math.min(18000, opts.filterCutoff));

    // If timbre changed, release old voices so the new timbre replaces them cleanly
    if (opts.timbre !== this.currentTimbre) {
      this.currentTimbre = opts.timbre;
      this.releaseAll(ctx, 0.22);
    }

    const targetChord = opts.frequencies.filter((f) => Number.isFinite(f) && f >= 25 && f <= 16000);
    const currentChord = Array.from(this.voices.values())
      .filter((v) => !v.isBass && !v.disposing)
      .map((v) => v.frequency);

    const diff = diffChordFrequencies(currentChord, targetChord);
    const removeSet = new Set(diff.remove.map((f) => voiceKey(f, false)));

    // Release chord voices that are no longer in the target chord
    for (const [k, voice] of this.voices.entries()) {
      if (!voice.isBass && removeSet.has(k)) {
        this.disposeVoice(ctx, voice, releaseSec);
        this.voices.delete(k);
      }
    }

    // Add newly introduced chord tones with stereo spread
    const total = Math.max(1, targetChord.length);
    const perVoiceGain = Math.min(0.24, 0.54 / Math.sqrt(total));
    for (const freq of diff.add) {
      const idx = targetChord.indexOf(freq);
      const pan = total <= 1 ? 0 : ((idx / (total - 1)) - 0.5) * 0.48;
      const key = voiceKey(freq, false);
      const voice = this.createVoice(ctx, input, {
        key,
        frequency: freq,
        isBass: false,
        timbre: opts.timbre,
        targetGain: perVoiceGain * this.masterVolume,
        cutoff: this.masterCutoff,
        pan,
        attackSec,
      });
      this.voices.set(key, voice);
    }

    // Rebalance kept voices smoothly
    for (const voice of this.voices.values()) {
      if (!voice.isBass && !voice.disposing) {
        this.updateVoiceGainAndFilter(ctx, voice, perVoiceGain * this.masterVolume, this.masterCutoff);
      }
    }

    // Manage dedicated continuous bass voice
    const bassFreq =
      opts.bassFrequency && Number.isFinite(opts.bassFrequency) && opts.bassFrequency >= 24
        ? opts.bassFrequency
        : null;
    const currentBass = Array.from(this.voices.values()).filter((v) => v.isBass && !v.disposing);
    if (!bassFreq) {
      for (const b of currentBass) {
        this.disposeVoice(ctx, b, releaseSec);
        this.voices.delete(b.key);
      }
    } else {
      const matching = currentBass.find((b) => Math.abs(b.frequency - bassFreq) <= 0.75);
      for (const b of currentBass) {
        if (b !== matching) {
          this.disposeVoice(ctx, b, releaseSec);
          this.voices.delete(b.key);
        }
      }
      if (!matching) {
        const key = voiceKey(bassFreq, true);
        const bassVoice = this.createVoice(ctx, input, {
          key,
          frequency: bassFreq,
          isBass: true,
          timbre: opts.timbre,
          targetGain: 0.24 * this.masterVolume,
          cutoff: Math.min(900, Math.max(180, this.masterCutoff * 0.45)),
          pan: 0,
          attackSec: attackSec * 1.15,
        });
        this.voices.set(key, bassVoice);
      } else {
        this.updateVoiceGainAndFilter(
          ctx,
          matching,
          0.24 * this.masterVolume,
          Math.min(900, Math.max(180, this.masterCutoff * 0.45)),
        );
      }
    }
  }

  modulate(ctx: AudioContext, volume: number, filterCutoff: number): void {
    this.masterVolume = Math.max(0.01, Math.min(1, volume));
    this.masterCutoff = Math.max(250, Math.min(18000, filterCutoff));
    const chordCount = Array.from(this.voices.values()).filter((v) => !v.isBass && !v.disposing).length;
    const perVoiceGain = Math.min(0.24, 0.54 / Math.sqrt(Math.max(1, chordCount)));

    for (const voice of this.voices.values()) {
      if (voice.disposing) continue;
      if (voice.isBass) {
        this.updateVoiceGainAndFilter(
          ctx,
          voice,
          0.24 * this.masterVolume,
          Math.min(900, Math.max(180, this.masterCutoff * 0.45)),
        );
      } else {
        this.updateVoiceGainAndFilter(ctx, voice, perVoiceGain * this.masterVolume, this.masterCutoff);
      }
    }
  }

  releaseAll(ctx: AudioContext | null, releaseSec = 0.42): void {
    if (!ctx) {
      this.voices.clear();
      return;
    }
    for (const voice of this.voices.values()) {
      this.disposeVoice(ctx, voice, releaseSec);
    }
    this.voices.clear();
  }

  private createVoice(
    ctx: AudioContext,
    input: AudioNode,
    params: {
      key: string;
      frequency: number;
      isBass: boolean;
      timbre: GestureTimbre;
      targetGain: number;
      cutoff: number;
      pan: number;
      attackSec: number;
    },
  ): ActiveVoice {
    const now = ctx.currentTime;
    const { key, frequency, isBass, timbre, targetGain, cutoff, pan, attackSec } = params;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = timbre === 'bright-pad' && !isBass ? 1.8 : 0.7;
    const voiceCutoff = this.computeCutoff(frequency, cutoff, timbre, isBass);
    filter.frequency.setValueAtTime(voiceCutoff, now);

    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, now);
    output.gain.linearRampToValueAtTime(Math.max(0.0002, targetGain), now + attackSec);

    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;

    filter.connect(output);
    output.connect(panner);
    panner.connect(input);

    const oscillators: OscillatorNode[] = [];
    const gains: GainNode[] = [];

    const addOsc = (type: OscillatorType, freq: number, detune: number, amp: number) => {
      if (freq > ctx.sampleRate / 2.2) return;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscillators.push(osc);
      gains.push(g);
    };

    if (isBass) {
      addOsc('sine', frequency, 0, 0.85);
      addOsc('triangle', frequency, 3, 0.22);
    } else if (timbre === 'rhodes') {
      addOsc('sine', frequency, -3, 0.72);
      addOsc('triangle', frequency * 2, 4, 0.16);
      addOsc('sine', frequency * 3, 0, 0.05);
    } else if (timbre === 'soft-organ') {
      addOsc('sine', frequency, 0, 0.56);
      addOsc('sine', frequency * 2, 2, 0.24);
      addOsc('triangle', frequency * 1.5, -2, 0.14);
    } else if (timbre === 'bright-pad') {
      addOsc('sawtooth', frequency, -7, 0.34);
      addOsc('sawtooth', frequency, 7, 0.34);
      addOsc('triangle', frequency * 0.5, 0, 0.18);
    } else if (timbre === 'glass-chime') {
      addOsc('sine', frequency, -2, 0.52);
      addOsc('sine', frequency * 2, 3, 0.24);
      addOsc('sine', frequency * 3, -4, 0.12);
      addOsc('triangle', frequency * 4, 0, 0.05);
    } else if (timbre === 'choir-pad') {
      addOsc('sawtooth', frequency, -9, 0.22);
      addOsc('triangle', frequency, 0, 0.42);
      addOsc('sawtooth', frequency, 9, 0.22);
      addOsc('sine', frequency * 2, 4, 0.1);
    } else if (timbre === 'guitar-pad') {
      addOsc('sawtooth', frequency, -3, 0.26);
      addOsc('triangle', frequency, 3, 0.44);
      addOsc('triangle', frequency * 2, 0, 0.16);
    } else {
      // warm-pad (default): silky sustained pad closely matching reference video
      addOsc('triangle', frequency, -5, 0.44);
      addOsc('sine', frequency, 5, 0.48);
      addOsc('sine', frequency * 2, 0, 0.09);
    }

    return {
      key,
      frequency,
      isBass,
      oscillators,
      gains,
      filter,
      panner,
      output,
      disposing: false,
    };
  }

  private computeCutoff(
    frequency: number,
    masterCutoff: number,
    timbre: GestureTimbre,
    isBass: boolean,
  ): number {
    if (isBass) return Math.min(820, Math.max(150, masterCutoff * 0.4));
    if (timbre === 'warm-pad') return Math.min(masterCutoff, Math.max(420, frequency * 4.5));
    if (timbre === 'rhodes') return Math.min(masterCutoff, Math.max(600, frequency * 6.5));
    if (timbre === 'soft-organ') return Math.min(masterCutoff, Math.max(700, frequency * 7.2));
    if (timbre === 'glass-chime') return Math.min(masterCutoff, Math.max(1200, frequency * 10));
    if (timbre === 'choir-pad') return Math.min(masterCutoff, Math.max(550, frequency * 3.8));
    if (timbre === 'guitar-pad') return Math.min(masterCutoff, Math.max(750, frequency * 5.2));
    return Math.min(18000, Math.max(450, masterCutoff));
  }

  private updateVoiceGainAndFilter(
    ctx: AudioContext,
    voice: ActiveVoice,
    targetGain: number,
    cutoff: number,
  ): void {
    const now = ctx.currentTime;
    voice.output.gain.setTargetAtTime(Math.max(0.0002, targetGain), now, 0.045);
    const voiceCutoff = this.computeCutoff(voice.frequency, cutoff, this.currentTimbre, voice.isBass);
    voice.filter.frequency.setTargetAtTime(voiceCutoff, now, 0.055);
  }

  private disposeVoice(ctx: AudioContext, voice: ActiveVoice, releaseSec: number): void {
    if (voice.disposing) return;
    voice.disposing = true;
    const now = ctx.currentTime;
    const safeRelease = Math.max(0.06, releaseSec);
    voice.output.gain.cancelScheduledValues(now);
    voice.output.gain.setValueAtTime(Math.max(0.0002, voice.output.gain.value), now);
    voice.output.gain.exponentialRampToValueAtTime(0.0001, now + safeRelease);

    const stopAtMs = Math.ceil((safeRelease + 0.08) * 1000);
    setTimeout(() => {
      for (const osc of voice.oscillators) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }
      for (const g of voice.gains) {
        try {
          g.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        voice.output.disconnect();
        voice.panner.disconnect();
        voice.filter.disconnect();
      } catch {
        // ignore
      }
    }, stopAtMs);
  }
}
