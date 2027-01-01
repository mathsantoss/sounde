import type { DrumPadId, InstrumentMode, MasterSettings, StringConfig, SynthStyle } from '@sounde/shared';
import { AmbienceEngine, type AmbienceType } from './ambienceEngine.js';
import { DroneManager } from './droneManager.js';
import { DrumEngine } from './drumEngine.js';
import { KarplusFallbackCache } from './karplusFallback.js';
import { MasterBus } from './masterBus.js';
import { PianoSampleEngine } from './pianoSampleEngine.js';
import { SustainedChordSynth, type SustainedChordOptions } from './sustainedChordSynth.js';

export type { AmbienceType };

const BALANCED_VOICES = 18;
const ULTRA_VOICES = 28;
const BALANCED_KARPLUS_DURATION = 4.2;
const ULTRA_KARPLUS_DURATION = 7.5;

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 18;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  if (k <= 0.01) {
    for (let i = 0; i < samples; i++) curve[i] = (i * 2) / samples - 1;
    return curve;
  }
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/**
 * Decoupled Web Audio API orchestrator.
 * Delegates ambience textures, sustained drones, and Karplus fallback synthesis
 * to dedicated cohesive modules for maximum maintainability and low coupling.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputBoostGain: GainNode | null = null;
  private outputBoost = 2.15; // Loud, clean default feeding into Brickwall Limiter (+6.6 dB)
  private masterBus: MasterBus | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private driveShaper: WaveShaperNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private reverbNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWet: GainNode | null = null;

  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));

  private readonly ambienceEngine = new AmbienceEngine();
  private readonly droneManager = new DroneManager();
  private readonly drumEngine = new DrumEngine();
  private readonly karplusFallback = new KarplusFallbackCache();
  private readonly pianoSampler = new PianoSampleEngine();
  private readonly sustainedSynth = new SustainedChordSynth();

  private workletNode: AudioWorkletNode | null = null;
  private workletLoading = false;
  private workletReady = false;
  private imagerNode: AudioWorkletNode | null = null;
  private stereoWidth = 1.0;
  private initialized = false;
  private masterSettings: MasterSettings | null = null;
  private lastDrive = -1;
  private activeVoices = 0;
  private quality: 'balanced' | 'ultra' = 'ultra';

  isReady(): boolean {
    return this.initialized && this.ctx !== null && this.ctx.state === 'running';
  }

  /**
   * Synchronously creates, configures iOS playback session, plays a 1-sample
   * silent buffer, and resumes AudioContext inside a user gesture (iOS/Android fix).
   */
  unlockSync(master?: MasterSettings): boolean {
    // Allow audio on iOS even when the physical silent/ringer switch is ON
    const nav = navigator as unknown as { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      try {
        nav.audioSession.type = 'playback';
      } catch {
        // ignore unsupported audioSession
      }
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.buildMasterGraph(this.ctx);
      this.initialized = true;
    }

    if (master) this.applyMasterSettings(master);

    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume();
    }

    // Play a 1-sample silent buffer to guarantee hardware audio unlock on iOS Safari
    try {
      const silent = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore if already running
    }

    return this.ctx.state === 'running' || this.initialized;
  }

  async ensureStarted(master?: MasterSettings): Promise<boolean> {
    this.unlockSync(master);
    if (!this.ctx) return false;
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      await this.ctx.resume();
    }
    return this.ctx.state === 'running';
  }

  private buildMasterGraph(ctx: AudioContext): void {
    this.driveShaper = ctx.createWaveShaper();
    this.driveShaper.curve = makeDriveCurve(0.08);
    this.driveShaper.oversample = '2x';

    this.masterFilter = ctx.createBiquadFilter();
    this.masterFilter.type = 'lowpass';
    this.masterFilter.frequency.value = 16500;
    this.masterFilter.Q.value = 0.7;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.85;

    // Post-master makeup boost so mobile/laptop speakers sound loud and clear
    this.outputBoostGain = ctx.createGain();
    this.outputBoostGain.gain.value = this.outputBoost;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -6;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.8;
    this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.timeData = new Float32Array(new ArrayBuffer(this.analyser.fftSize));

    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createImpulseResponse(ctx, 3.2, 2.4);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.34;

    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.28;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.38;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.16;

    this.driveShaper.connect(this.masterFilter);
    this.masterFilter.connect(this.masterGain);

    this.masterFilter.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWet);
    this.reverbWet.connect(this.masterGain);

    this.masterFilter.connect(this.delayNode);
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayNode.connect(this.delayWet);
    this.delayWet.connect(this.masterGain);

    this.masterGain.connect(this.outputBoostGain);
    this.outputBoostGain.connect(this.compressor);
    this.masterBus = new MasterBus(ctx);
    this.compressor.connect(this.masterBus.input);
    this.masterBus.output.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    void this.initKarplusWorklet(ctx);
    void this.initStereoImagerWorklet(ctx);
  }

  private async initStereoImagerWorklet(ctx: AudioContext): Promise<void> {
    if (!ctx.audioWorklet || !this.masterBus || !this.analyser || this.imagerNode) return;
    try {
      await ctx.audioWorklet.addModule('/worklets/stereo-imager-processor.js');
      const imager = new AudioWorkletNode(ctx, 'stereo-imager-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        parameterData: { width: this.stereoWidth },
      });
      // Splice Mid/Side Stereo Imager cleanly between MasterBus limiter and Analyser
      this.masterBus.output.disconnect(this.analyser);
      this.masterBus.output.connect(imager);
      imager.connect(this.analyser);
      this.imagerNode = imager;
    } catch {
      // Fallback transparently to direct MasterBus -> Analyser when AudioWorklet isn't available
    }
  }

  private async initKarplusWorklet(ctx: AudioContext): Promise<void> {
    if (this.workletLoading || this.workletReady || !ctx.audioWorklet) return;
    this.workletLoading = true;
    try {
      await ctx.audioWorklet.addModule('/worklets/karplus-processor.js');
      const node = new AudioWorkletNode(ctx, 'karplus-strong-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      const input = this.getInputNode();
      if (input) node.connect(input);
      this.workletNode = node;
      this.workletReady = true;
    } catch {
      this.workletReady = false;
    } finally {
      this.workletLoading = false;
    }
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        channel[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay) * 0.65;
      }
    }
    return impulse;
  }

  private pitchFactor(overridePitch?: number): number {
    return (overridePitch ?? this.masterSettings?.referencePitch ?? 440) / 440;
  }

  private getInputNode(): AudioNode | null {
    return this.driveShaper ?? this.masterFilter;
  }

  private reserveVoice(): boolean {
    const cap = this.quality === 'ultra' ? ULTRA_VOICES : BALANCED_VOICES;
    if (this.activeVoices >= cap) return false;
    this.activeVoices++;
    return true;
  }

  private releaseVoiceAfter(node: AudioScheduledSourceNode): void {
    node.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      node.disconnect();
    };
  }

  applyMasterSettings(settings: MasterSettings): void {
    this.masterSettings = settings;
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.masterFilter ||
      !this.reverbWet ||
      !this.delayWet ||
      !this.delayNode ||
      !this.delayFeedback ||
      !this.driveShaper
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.volume, now, 0.02);
    this.masterFilter.frequency.setTargetAtTime(settings.lowpassCutoff, now, 0.03);
    this.reverbWet.gain.setTargetAtTime(settings.reverbMix * 0.85, now, 0.03);
    this.delayWet.gain.setTargetAtTime(settings.delayMix * 0.65, now, 0.03);
    this.delayNode.delayTime.setTargetAtTime(settings.delayTime, now, 0.04);
    this.delayFeedback.gain.setTargetAtTime(Math.min(0.85, settings.delayFeedback ?? 0.38), now, 0.03);

    if (typeof settings.outputBoost === 'number') {
      this.setOutputBoost(settings.outputBoost);
    }
    this.setMasterEq(settings.eqLowDb ?? 0, settings.eqMidDb ?? 0, settings.eqHighDb ?? 0);
    this.setStereoWidth(settings.stereoWidth ?? 1.0);

    const drive = settings.drive ?? 0.08;
    if (Math.abs(drive - this.lastDrive) > 0.01) {
      this.driveShaper.curve = makeDriveCurve(drive);
      this.lastDrive = drive;
    }

    const nextQuality = settings.audioQuality ?? 'ultra';
    if (nextQuality !== this.quality) {
      this.quality = nextQuality;
      this.driveShaper.oversample = nextQuality === 'ultra' ? '2x' : 'none';
      if (this.reverbNode) {
        this.reverbNode.buffer = this.createImpulseResponse(
          this.ctx,
          nextQuality === 'ultra' ? 3.2 : 2.4,
          2.4,
        );
      }
    }
  }

  pluck(string: StringConfig, velocity = 0.85, master?: MasterSettings): void {
    if (string.muted) return;
    if (master && master !== this.masterSettings) this.applyMasterSettings(master);
    if (!this.ctx || !this.getInputNode()) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const scaledFreq = Math.min(20000, Math.max(20, string.frequency * this.pitchFactor()));
    const effective = { ...string, frequency: scaledFreq };
    const clampedVel = Math.min(1, Math.max(0.12, velocity));

    if (effective.waveform === 'karplus') this.playKarplusPluck(effective, clampedVel);
    else if (effective.waveform === 'harmonic') this.playHarmonicPluck(effective, clampedVel);
    else this.playOscillatorPluck(effective, clampedVel);
  }

  playAutoNote(opts: {
    stringId?: string;
    frequency: number;
    velocity: number;
    duration: number;
    waveform: 'karplus' | 'harmonic' | 'sine' | 'triangle' | 'sawtooth';
    pan?: number;
    volume?: number;
    damping?: number;
    referencePitch?: number;
  }): void {
    if (!this.ctx || !this.getInputNode()) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const freq = Math.min(20000, Math.max(20, opts.frequency * this.pitchFactor(opts.referencePitch)));
    const temp: StringConfig = {
      id: opts.stringId ?? 'auto',
      label: 'auto',
      frequency: freq,
      lengthRatio: 0.7,
      thickness: 2.5,
      waveform: opts.waveform,
      colorMode: 'spectrum',
      customColor: '#00e5ff',
      glowIntensity: 1.2,
      volume: opts.volume ?? 0.6,
      pan: opts.pan ?? 0,
      decay: opts.duration,
      damping: opts.damping ?? 0.3,
      harmonics: 0.62,
      sustain: false,
      muted: false,
      solo: false,
    };
    const vel = Math.min(1, Math.max(0.12, opts.velocity));
    if (temp.waveform === 'karplus') this.playKarplusPluck(temp, vel);
    else if (temp.waveform === 'harmonic') this.playHarmonicPluck(temp, vel);
    else this.playOscillatorPluck(temp, vel);
  }

  private playKarplusPluck(string: StringConfig, velocity: number): void {
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({
        type: 'pluck',
        stringId: string.id,
        frequency: string.frequency,
        velocity,
        decay: string.decay,
        damping: string.damping,
        harmonics: string.harmonics,
        volume: string.volume,
        pan: string.pan,
      });
      return;
    }

    const input = this.getInputNode();
    if (!this.ctx || !input || !this.reserveVoice()) return;
    const ctx = this.ctx;
    const maxDur = this.quality === 'ultra' ? ULTRA_KARPLUS_DURATION : BALANCED_KARPLUS_DURATION;
    const buffer = this.karplusFallback.getOrBuild(ctx, string, maxDur);
    const duration = Math.min(string.decay, maxDur);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(20000, Math.max(250, string.frequency * (4 + (1 - string.damping) * 14)));
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(Math.min(0.95, string.volume * velocity * 0.55), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(input);
    this.releaseVoiceAfter(source);
    source.start(now);
    source.stop(now + duration + 0.04);
  }

  private playHarmonicPluck(string: StringConfig, velocity: number): void {
    const input = this.getInputNode();
    if (!this.ctx || !input || !this.reserveVoice()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = Math.min(string.decay, 6.5);

    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;
    panner.connect(input);

    const isSubBass = string.frequency < 110;
    const masterStrGain = ctx.createGain();
    masterStrGain.gain.setValueAtTime(0.0001, now);
    masterStrGain.gain.linearRampToValueAtTime(
      Math.min(0.82, string.volume * velocity * (isSubBass ? 0.56 : 0.34)),
      now + 0.008,
    );
    masterStrGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    masterStrGain.connect(panner);

    const partials = this.quality === 'ultra' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4];
    for (let i = 0; i < partials.length; i++) {
      const ratio = partials[i];
      const freq = string.frequency * ratio;
      if (freq > ctx.sampleRate / 2.2) break;
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const pGain = ctx.createGain();
      const baseHarm = isSubBass ? Math.max(0.75, string.harmonics) : string.harmonics;
      const partialAmp = i === 0 ? 1 : baseHarm / Math.pow(ratio, isSubBass ? 0.95 : 1.32);
      pGain.gain.setValueAtTime(Math.max(0.0001, partialAmp * 0.65), now);
      pGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + Math.max(0.18, duration / (1 + i * (0.28 + string.damping * 0.65))),
      );
      osc.connect(pGain);
      pGain.connect(masterStrGain);
      if (i === 0) this.releaseVoiceAfter(osc);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    }
  }

  private playOscillatorPluck(string: StringConfig, velocity: number): void {
    const input = this.getInputNode();
    if (!this.ctx || !input || !this.reserveVoice()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = Math.min(string.decay, 6.5);

    const osc = ctx.createOscillator();
    osc.type = string.waveform as OscillatorType;
    osc.frequency.setValueAtTime(string.frequency, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      Math.min(20000, Math.max(180, string.frequency * (5 + (1 - string.damping) * 14))),
      now,
    );
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(120, string.frequency * (1.4 + (1 - string.damping) * 2.4)),
      now + duration * 0.75,
    );

    const isSubBass = string.frequency < 110;
    const peakGain = Math.min(0.88, string.volume * velocity * (isSubBass ? 0.56 : 0.36));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(input);

    // Psychoacoustic "missing fundamental" harmonics for sub-bass/bass strings (< 110 Hz)
    // so Sub C1 (32.7 Hz) and low bass are clearly audible on phone & laptop speakers.
    if (isSubBass) {
      const subHarmonics: Array<{ ratio: number; level: number; type: OscillatorType }> = [
        { ratio: 2, level: 0.58, type: 'triangle' },
        { ratio: 3, level: 0.36, type: 'sine' },
        { ratio: 4, level: 0.24, type: 'sine' },
        { ratio: 5, level: 0.12, type: 'sine' },
      ];
      for (const h of subHarmonics) {
        const hf = string.frequency * h.ratio;
        if (hf >= ctx.sampleRate / 2.2) break;
        const hOsc = ctx.createOscillator();
        hOsc.type = h.type;
        hOsc.frequency.setValueAtTime(hf, now);
        const hGain = ctx.createGain();
        hGain.gain.setValueAtTime(h.level * Math.max(0.45, string.harmonics), now);
        hGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.28, duration / (1 + (h.ratio - 1) * 0.35)));
        hOsc.connect(hGain);
        hGain.connect(filter);
        hOsc.start(now);
        hOsc.stop(now + duration + 0.04);
      }
    } else if (string.harmonics > 0.12 && string.frequency * 2 < ctx.sampleRate / 2.2) {
      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(string.frequency * 2, now);
      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = string.harmonics * 0.24;
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      overtone.start(now);
      overtone.stop(now + duration + 0.04);
    }

    this.releaseVoiceAfter(osc);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  playDrum(padId: DrumPadId, velocity = 0.85): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.drumEngine.play(this.ctx, input, padId, velocity);
  }

  playSynthVoice(opts: {
    frequency: number;
    velocity?: number;
    duration?: number;
    style: SynthStyle;
    volume?: number;
    pan?: number;
    stringId?: string;
    damping?: number;
  }): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();

    const freq = Math.min(20000, Math.max(20, opts.frequency * this.pitchFactor()));
    const vel = Math.min(1, Math.max(0.12, opts.velocity ?? 0.8));
    const dur = Math.min(9, Math.max(0.25, opts.duration ?? 2.8));
    const vol = opts.volume ?? 0.68;

    if (opts.style === 'karplus') {
      this.playKarplusPluck(
        {
          id: opts.stringId ?? 'synth',
          label: 'synth',
          frequency: freq,
          lengthRatio: 0.7,
          thickness: 2.5,
          waveform: 'karplus',
          colorMode: 'spectrum',
          customColor: '#00e5ff',
          glowIntensity: 1.2,
          volume: vol,
          pan: opts.pan ?? 0,
          decay: dur,
          damping: opts.damping ?? 0.25,
          harmonics: 0.72,
          sustain: false,
          muted: false,
          solo: false,
        },
        vel,
      );
      return;
    }

    if (!this.reserveVoice()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.value = opts.pan ?? 0;
    panner.connect(input);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const gain = ctx.createGain();
    filter.connect(gain);
    gain.connect(panner);

    if (opts.style === 'bright') {
      filter.frequency.setValueAtTime(Math.min(18000, freq * 8), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 2.2), now + dur * 0.7);
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * vel * 0.28, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq, now);
      o1.detune.value = -7;
      o2.detune.value = 7;
      o1.connect(filter);
      o2.connect(filter);
      this.releaseVoiceAfter(o1);
      o1.start(now);
      o2.start(now);
      o1.stop(now + dur + 0.05);
      o2.stop(now + dur + 0.05);
      return;
    }

    if (opts.style === 'warm') {
      filter.frequency.setValueAtTime(Math.min(6000, freq * 3.5), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * vel * 0.34, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.4);

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 1.004, now);
      o1.connect(filter);
      o2.connect(filter);
      this.releaseVoiceAfter(o1);
      o1.start(now);
      o2.start(now);
      o1.stop(now + dur + 0.45);
      o2.stop(now + dur + 0.45);
      return;
    }

    if (opts.style === 'fm-bell') {
      filter.frequency.setValueAtTime(16000, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol * vel * 0.32, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      carrier.type = 'sine';
      mod.type = 'sine';
      carrier.frequency.setValueAtTime(freq, now);
      mod.frequency.setValueAtTime(freq * 2.0, now);
      modGain.gain.setValueAtTime(freq * 1.6 * vel, now);
      modGain.gain.exponentialRampToValueAtTime(1, now + dur * 0.45);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(filter);
      this.releaseVoiceAfter(carrier);
      carrier.start(now);
      mod.start(now);
      carrier.stop(now + dur + 0.05);
      mod.stop(now + dur + 0.05);
      return;
    }

    // sub-bass
    filter.frequency.setValueAtTime(Math.max(120, Math.min(900, freq * 2.6)), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol * vel * 0.48, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq > 180 ? freq * 0.5 : freq, now);
    sub.connect(filter);
    this.releaseVoiceAfter(sub);
    sub.start(now);
    sub.stop(now + dur + 0.05);
  }

  /**
   * Dedicated realistic Guitar voice:
   * - Short filtered-noise pick attack transient
   * - Dual detuned string body (sawtooth + triangle) with palm/damping decay
   * - Guitar body resonance peaking EQ (low-mid 190Hz + presence 2.4kHz)
   * - Subtle tube warmth saturation + cabinet lowpass
   */
  private playGuitarNote(opts: {
    frequency: number;
    velocity?: number;
    duration?: number;
    volume?: number;
    pan?: number;
    damping?: number;
  }): void {
    const input = this.getInputNode();
    if (!this.ctx || !input || !this.reserveVoice()) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = Math.min(16000, Math.max(40, opts.frequency * this.pitchFactor()));
    const vel = Math.min(1, Math.max(0.15, opts.velocity ?? 0.85));
    const dur = Math.min(6.5, Math.max(0.4, opts.duration ?? 3.2));
    const damping = opts.damping ?? 0.22;
    const vol = (opts.volume ?? 0.78) * vel;

    const panner = ctx.createStereoPanner();
    panner.pan.value = opts.pan ?? 0;
    panner.connect(input);

    // Subtle amp/tube saturation
    const drive = ctx.createWaveShaper();
    drive.curve = makeDriveCurve(0.28 + vel * 0.16);
    drive.oversample = this.quality === 'ultra' ? '2x' : 'none';

    // Guitar body low-mid warmth (~190 Hz)
    const bodyEq = ctx.createBiquadFilter();
    bodyEq.type = 'peaking';
    bodyEq.frequency.value = Math.min(320, Math.max(120, freq * 0.95));
    bodyEq.Q.value = 1.6;
    bodyEq.gain.value = 4.2;

    // Pick presence (~2.4 kHz)
    const presenceEq = ctx.createBiquadFilter();
    presenceEq.type = 'peaking';
    presenceEq.frequency.value = 2400;
    presenceEq.Q.value = 1.4;
    presenceEq.gain.value = 3.2;

    // Dynamic lowpass modeling string harmonic decay & cabinet roll-off
    const cabFilter = ctx.createBiquadFilter();
    cabFilter.type = 'lowpass';
    cabFilter.Q.value = 1.1;
    const startCut = Math.min(6800, Math.max(1600, freq * (9 + vel * 6) * (1 - damping * 0.45)));
    cabFilter.frequency.setValueAtTime(startCut, now);
    cabFilter.frequency.exponentialRampToValueAtTime(
      Math.max(420, freq * 2.1),
      now + Math.max(0.22, dur * 0.55),
    );

    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.0001, now);
    outGain.gain.linearRampToValueAtTime(Math.min(0.62, vol * 0.38), now + 0.004);
    outGain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.14), now + 0.24);
    outGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    // String oscillators (slight pluck pitch bend down in first 35ms)
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq * (1 + vel * 0.009), now);
    o1.frequency.exponentialRampToValueAtTime(freq, now + 0.038);

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq, now);
    o2.detune.value = 3.5;

    const g1 = ctx.createGain();
    g1.gain.value = 0.62;
    const g2 = ctx.createGain();
    g2.gain.value = 0.48;

    o1.connect(g1);
    o2.connect(g2);
    g1.connect(drive);
    g2.connect(drive);

    // Short filtered noise burst simulating a plectrum/pick strike
    const pickSamples = Math.max(64, Math.floor(ctx.sampleRate * 0.018));
    const pickBuf = ctx.createBuffer(1, pickSamples, ctx.sampleRate);
    const pickData = pickBuf.getChannelData(0);
    for (let i = 0; i < pickSamples; i++) {
      pickData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / pickSamples, 2.2);
    }
    const pickSrc = ctx.createBufferSource();
    pickSrc.buffer = pickBuf;
    const pickBp = ctx.createBiquadFilter();
    pickBp.type = 'bandpass';
    pickBp.frequency.value = Math.min(4800, Math.max(1200, freq * 4.2));
    pickBp.Q.value = 1.8;
    const pickGain = ctx.createGain();
    pickGain.gain.value = 0.55 * vel;
    pickSrc.connect(pickBp);
    pickBp.connect(pickGain);
    pickGain.connect(drive);

    drive.connect(bodyEq);
    bodyEq.connect(presenceEq);
    presenceEq.connect(cabFilter);
    cabFilter.connect(outGain);
    outGain.connect(panner);

    this.releaseVoiceAfter(o1);
    o1.start(now);
    o2.start(now);
    pickSrc.start(now);
    o1.stop(now + dur + 0.05);
    o2.stop(now + dur + 0.05);
    pickSrc.stop(now + 0.03);
  }

  playInstrumentNote(
    mode: InstrumentMode,
    synthStyle: SynthStyle,
    opts: {
      frequency: number;
      velocity?: number;
      duration?: number;
      volume?: number;
      pan?: number;
      stringId?: string;
      damping?: number;
    },
  ): void {
    if (mode === 'drums') {
      const pads: DrumPadId[] = ['kick', 'snare', 'hihat-closed', 'tom', 'hihat-open', 'crash'];
      const idx = Math.min(
        pads.length - 1,
        Math.max(0, Math.floor((Math.log(Math.max(20, opts.frequency) / 40) / Math.log(200)) * pads.length)),
      );
      this.playDrum(pads[idx], opts.velocity ?? 0.85);
      return;
    }
    if (mode === 'synth') {
      this.playSynthVoice({ ...opts, style: synthStyle });
      return;
    }
    if (mode === 'piano') {
      const input = this.getInputNode();
      const targetFreq = Math.min(20000, Math.max(20, opts.frequency * this.pitchFactor()));
      if (this.ctx && input) {
        const playedSample = this.pianoSampler.play(this.ctx, input, {
          stringId: opts.stringId ?? 'piano',
          frequency: targetFreq,
          velocity: opts.velocity ?? 0.85,
          duration: opts.duration ?? 3.6,
          volume: opts.volume ?? 0.78,
          pan: opts.pan ?? 0,
        });
        if (playedSample) return;
      }
      this.playHarmonicPluck(
        {
          id: opts.stringId ?? 'piano',
          label: 'piano',
          frequency: targetFreq,
          lengthRatio: 0.7,
          thickness: 2.5,
          waveform: 'harmonic',
          colorMode: 'spectrum',
          customColor: '#ffbe0b',
          glowIntensity: 1.2,
          volume: opts.volume ?? 0.78,
          pan: opts.pan ?? 0,
          decay: opts.duration ?? 2.4,
          damping: 0.42,
          harmonics: 0.78,
          sustain: false,
          muted: false,
          solo: false,
        },
        opts.velocity ?? 0.85,
      );
      return;
    }
    if (mode === 'guitar') {
      this.playGuitarNote(opts);
      return;
    }
    // 'strings' -> Karplus-Strong AudioWorklet
    this.playKarplusPluck(
      {
        id: opts.stringId ?? mode,
        label: mode,
        frequency: Math.min(20000, Math.max(20, opts.frequency * this.pitchFactor())),
        lengthRatio: 0.7,
        thickness: 2.5,
        waveform: 'karplus',
        colorMode: 'spectrum',
        customColor: '#00e5ff',
        glowIntensity: 1.2,
        volume: opts.volume ?? 0.76,
        pan: opts.pan ?? 0,
        decay: opts.duration ?? 3.8,
        damping: opts.damping ?? 0.28,
        harmonics: 0.68,
        sustain: false,
        muted: false,
        solo: false,
      },
      opts.velocity ?? 0.85,
    );
  }

  muteString(stringId: string, amount = 0.85): void {
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'mute', stringId, amount });
    }
    if (this.ctx) {
      this.pianoSampler.mute(this.ctx, stringId, amount);
    }
  }

  bendString(stringId: string, semitones: number): void {
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'bend', stringId, semitones });
    }
    if (this.ctx) {
      this.pianoSampler.bend(this.ctx, stringId, semitones);
    }
  }

  preloadPianoSamples(): void {
    if (this.ctx) this.pianoSampler.preload(this.ctx);
  }

  setAmbience(type: AmbienceType, volume = 0.14): void {
    if (!this.ctx || !this.masterGain) return;
    this.ambienceEngine.set(this.ctx, this.masterGain, type, volume);
  }

  stopAmbience(): void {
    this.ambienceEngine.stop(this.ctx);
  }

  syncDrones(strings: StringConfig[]): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    this.droneManager.sync(this.ctx, input, strings, this.pitchFactor());
  }

  stopAllDrones(): void {
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'stopAll' });
    }
    this.pianoSampler.stopAll(this.ctx);
    this.droneManager.stopAll(this.ctx);
    this.sustainedSynth.releaseAll(this.ctx, 0.14);
  }

  setSustainedChord(opts: SustainedChordOptions): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.sustainedSynth.setChord(this.ctx, input, {
      ...opts,
      frequencies: opts.frequencies.map((f) => f * this.pitchFactor()),
      bassFrequency: opts.bassFrequency ? opts.bassFrequency * this.pitchFactor() : null,
    });
  }

  modulateSustainedChord(volume: number, filterCutoff: number, vibratoDepth?: number): void {
    if (!this.ctx) return;
    this.sustainedSynth.modulate(this.ctx, volume, filterCutoff, vibratoDepth);
  }

  releaseSustainedChord(releaseSec = 0.42): void {
    this.sustainedSynth.releaseAll(this.ctx, releaseSec);
  }

  /**
   * Post-master makeup gain boost (0.5x .. 3.0x) to compensate for quiet
   * mobile speakers even when device media volume is at maximum.
   */
  setOutputBoost(boost: number): void {
    const clamped = Math.max(0.5, Math.min(3.0, boost));
    this.outputBoost = clamped;
    if (this.ctx && this.outputBoostGain) {
      this.outputBoostGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
    }
  }

  getOutputBoost(): number {
    return this.outputBoost;
  }

  setMasterEq(lowDb: number, midDb: number, highDb: number): void {
    if (!this.ctx || !this.masterBus) return;
    this.masterBus.setEq(this.ctx, lowDb, midDb, highDb);
  }

  setStereoWidth(width: number): void {
    const clamped = Math.max(0, Math.min(2, width));
    this.stereoWidth = clamped;
    if (this.ctx && this.imagerNode) {
      const param = this.imagerNode.parameters.get('width');
      if (param) param.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
    }
  }

  getRecordTapNode(): AudioNode | null {
    return this.compressor;
  }

  getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  getFrequencyData(): Uint8Array<ArrayBuffer> {
    if (!this.analyser) return this.freqData;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  getTimeDomainData(): Float32Array<ArrayBuffer> {
    if (!this.analyser) return this.timeData;
    this.analyser.getFloatTimeDomainData(this.timeData);
    return this.timeData;
  }

  getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }
}

export const sharedAudioEngine = new AudioEngine();
