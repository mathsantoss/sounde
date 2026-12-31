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
  /** Humanized strum stagger per note (ms). 0 = simultaneous */
  strumMs?: number;
  strumDirection?: 'up' | 'down';
  /** Subtle tactile noise burst on chord transitions */
  organicTexture?: boolean;
  /** Vibrato LFO depth (0..1) */
  vibratoDepth?: number;
  /** Optional secondary timbre for tilt crossfade */
  secondaryTimbre?: GestureTimbre;
  /** 0 = pure timbre A, 1 = pure timbre B */
  timbreBlend?: number;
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
  private vibratoLfo: OscillatorNode | null = null;
  private vibratoGain: GainNode | null = null;
  private vibratoCtx: AudioContext | null = null;

  private ensureVibratoLfo(ctx: AudioContext): GainNode {
    if (this.vibratoCtx !== ctx || !this.vibratoLfo || !this.vibratoGain) {
      this.vibratoCtx = ctx;
      this.vibratoLfo = ctx.createOscillator();
      this.vibratoLfo.type = 'sine';
      this.vibratoLfo.frequency.value = 5.2;
      this.vibratoGain = ctx.createGain();
      this.vibratoGain.gain.value = 0;
      this.vibratoLfo.connect(this.vibratoGain);
      this.vibratoLfo.start();
    }
    return this.vibratoGain;
  }

  private playOrganicBurst(ctx: AudioContext, input: AudioNode, volume: number): void {
    const dur = 0.04;
    const samples = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, samples, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      const env = Math.sin((i / samples) * Math.PI);
      data[i] = last * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'lowpass';
    bp.frequency.value = 680;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.value = Math.min(0.055, 0.035 * volume);
    src.connect(bp);
    bp.connect(g);
    g.connect(input);
    src.start();
  }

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

    // Add newly introduced chord tones with stereo spread & optional humanized strum
    const total = Math.max(1, targetChord.length);
    const perVoiceGain = Math.min(0.42, 0.88 / Math.sqrt(total));
    const orderedAdd =
      opts.strumDirection === 'down' ? [...diff.add].sort((a, b) => b - a) : [...diff.add].sort((a, b) => a - b);
    const strumSec = Math.max(0, Math.min(0.055, (opts.strumMs ?? 0) / 1000));
    const blend = Math.max(0, Math.min(1, opts.timbreBlend ?? 0));

    if (opts.organicTexture && orderedAdd.length > 0) {
      this.playOrganicBurst(ctx, input, this.masterVolume);
    }

    if (typeof opts.vibratoDepth === 'number') {
      const vib = this.ensureVibratoLfo(ctx);
      vib.gain.setTargetAtTime(Math.max(0, Math.min(1, opts.vibratoDepth)) * 14, ctx.currentTime, 0.08);
    }

    const activeTimbre: GestureTimbre =
      opts.secondaryTimbre && blend > 0.55 ? opts.secondaryTimbre : opts.timbre;

    orderedAdd.forEach((freq, orderIdx) => {
      const idx = targetChord.indexOf(freq);
      const pan = total <= 1 ? 0 : ((idx / (total - 1)) - 0.5) * 0.48;
      const key = voiceKey(freq, false);
      const voice = this.createVoice(ctx, input, {
        key,
        frequency: freq,
        isBass: false,
        timbre: activeTimbre,
        targetGain: perVoiceGain * this.masterVolume,
        cutoff: this.masterCutoff,
        pan,
        attackSec,
        delaySec: orderIdx * strumSec,
      });
      this.voices.set(key, voice);
    });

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
          targetGain: 0.44 * this.masterVolume,
          cutoff: Math.min(950, Math.max(220, this.masterCutoff * 0.48)),
          pan: 0,
          attackSec: attackSec * 1.15,
        });
        this.voices.set(key, bassVoice);
      } else {
        this.updateVoiceGainAndFilter(
          ctx,
          matching,
          0.44 * this.masterVolume,
          Math.min(950, Math.max(220, this.masterCutoff * 0.48)),
        );
      }
    }
  }

  modulate(ctx: AudioContext, volume: number, filterCutoff: number, vibratoDepth?: number): void {
    this.masterVolume = Math.max(0.01, Math.min(1, volume));
    this.masterCutoff = Math.max(250, Math.min(18000, filterCutoff));
    if (typeof vibratoDepth === 'number') {
      const vib = this.ensureVibratoLfo(ctx);
      vib.gain.setTargetAtTime(Math.max(0, Math.min(1, vibratoDepth)) * 14, ctx.currentTime, 0.08);
    }
    const chordCount = Array.from(this.voices.values()).filter((v) => !v.isBass && !v.disposing).length;
    const perVoiceGain = Math.min(0.42, 0.88 / Math.sqrt(Math.max(1, chordCount)));

    for (const voice of this.voices.values()) {
      if (voice.disposing) continue;
      if (voice.isBass) {
        this.updateVoiceGainAndFilter(
          ctx,
          voice,
          0.44 * this.masterVolume,
          Math.min(950, Math.max(220, this.masterCutoff * 0.48)),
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
      delaySec?: number;
    },
  ): ActiveVoice {
    const startAt = ctx.currentTime + (params.delaySec ?? 0);
    const now = startAt;
    const { key, frequency, isBass, timbre, targetGain, cutoff, pan, attackSec } = params;

    const filter = ctx.createBiquadFilter();
    filter.type = timbre === 'choir-pad' && !isBass ? 'bandpass' : 'lowpass';
    filter.Q.value =
      timbre === 'choir-pad' && !isBass
        ? 2.8
        : timbre === 'bright-pad' && !isBass
          ? 2.2
          : timbre === 'guitar-pad' && !isBass
            ? 1.5
            : 0.7;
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

    const vibNode = !isBass ? this.ensureVibratoLfo(ctx) : null;
    const addOsc = (type: OscillatorType, freq: number, detune: number, amp: number) => {
      if (freq > ctx.sampleRate / 2.2) return;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);
      if (vibNode) vibNode.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = amp;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      oscillators.push(osc);
      gains.push(g);
    };

    if (isBass) {
      addOsc('sine', frequency, 0, 0.92);
      addOsc('triangle', frequency, 3, 0.24);
    } else if (timbre === 'rhodes') {
      // Electric piano: warm fundamental + bell tine attack transient
      addOsc('sine', frequency, -2, 0.78);
      addOsc('triangle', frequency * 2, 3, 0.22);
      const tineOsc = ctx.createOscillator();
      const tineGain = ctx.createGain();
      tineOsc.type = 'sine';
      tineOsc.frequency.setValueAtTime(frequency * 4, now);
      tineGain.gain.setValueAtTime(0.32, now);
      tineGain.gain.exponentialRampToValueAtTime(0.015, now + 0.32);
      tineOsc.connect(tineGain);
      tineGain.connect(filter);
      tineOsc.start(now);
      oscillators.push(tineOsc);
      gains.push(tineGain);
    } else if (timbre === 'soft-organ') {
      // Classic additive drawbar organ (16', 8', 4', 2 2/3')
      addOsc('sine', frequency * 0.5, 0, 0.24);
      addOsc('sine', frequency, 0, 0.52);
      addOsc('sine', frequency * 2, 1, 0.32);
      addOsc('sine', frequency * 3, -1, 0.16);
      addOsc('sine', frequency * 4, 2, 0.08);
    } else if (timbre === 'bright-pad') {
      // Wide super-saw pad responsive to right-hand tilt filter sweep
      addOsc('sawtooth', frequency, -14, 0.28);
      addOsc('sawtooth', frequency, 0, 0.32);
      addOsc('sawtooth', frequency, 14, 0.28);
      addOsc('triangle', frequency * 0.5, 0, 0.16);
    } else if (timbre === 'glass-chime') {
      // Inharmonic crystalline bell/celesta partials
      addOsc('sine', frequency, -1, 0.54);
      addOsc('sine', frequency * 2.756, 2, 0.22);
      addOsc('sine', frequency * 4.07, -3, 0.1);
    } else if (timbre === 'choir-pad') {
      // Vocal formant choir pad (routed through resonant bandpass filter)
      addOsc('sawtooth', frequency, -10, 0.38);
      addOsc('sawtooth', frequency, 10, 0.38);
      addOsc('triangle', frequency * 0.5, 0, 0.22);
    } else if (timbre === 'guitar-pad') {
      // Gritty guitar-body swell with pronounced odd harmonics
      addOsc('square', frequency, -4, 0.22);
      addOsc('sawtooth', frequency, 4, 0.32);
      addOsc('triangle', frequency * 2, 0, 0.18);
    } else {
      // warm-pad (default): silky dark sustained pad closely matching reference video
      addOsc('triangle', frequency, -6, 0.44);
      addOsc('sine', frequency, 6, 0.52);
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
    if (isBass) return Math.min(950, Math.max(220, masterCutoff * 0.48));
    if (timbre === 'warm-pad') return Math.min(masterCutoff, Math.max(720, frequency * 4.5));
    if (timbre === 'rhodes') return Math.min(masterCutoff, Math.max(1100, frequency * 8.0));
    if (timbre === 'soft-organ') return Math.min(masterCutoff, Math.max(1800, frequency * 9.5));
    if (timbre === 'glass-chime') return Math.min(18000, Math.max(2600, frequency * 12));
    if (timbre === 'choir-pad') return Math.min(2200, Math.max(740, 1050 + (masterCutoff / 18000) * 580));
    if (timbre === 'guitar-pad') return Math.min(masterCutoff, Math.max(1200, frequency * 6.0));
    return Math.min(18000, Math.max(850, masterCutoff));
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
    const safeRelease = Math.max(0.08, releaseSec);
    // Smooth click-free exponential fade using setTargetAtTime (never jumps .value mid-ramp)
    const gainParam = voice.output.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => void };
    if (typeof gainParam.cancelAndHoldAtTime === 'function') {
      gainParam.cancelAndHoldAtTime(now);
    } else {
      gainParam.cancelScheduledValues(now);
    }
    gainParam.setTargetAtTime(0.0001, now, Math.max(0.025, safeRelease * 0.25));

    const stopAtMs = Math.ceil((safeRelease + 0.14) * 1000);
    const vibNode = this.vibratoGain;
    setTimeout(() => {
      for (const osc of voice.oscillators) {
        if (vibNode) {
          try {
            vibNode.disconnect(osc.detune);
          } catch {
            // ignore if already disconnected
          }
        }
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
