import type { MasterSettings, StringConfig } from '@sounde/shared';

interface DroneVoice {
  oscillators: OscillatorNode[];
  gains: GainNode[];
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
  output: GainNode;
}

interface AmbienceVoice {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  type: 'rain' | 'wind';
}

function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 18;
  const samples = 512;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  if (k <= 0.01) {
    for (let i = 0; i < samples; i++) {
      curve[i] = (i * 2) / samples - 1;
    }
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
 * Decoupled Web Audio API synthesis engine.
 * Zero React dependencies; controlled via clean imperative methods.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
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

  private drones = new Map<string, DroneVoice>();
  private ambience: AmbienceVoice | null = null;
  private initialized = false;
  private masterSettings: MasterSettings | null = null;
  private lastDrive = -1;

  isReady(): boolean {
    return this.initialized && this.ctx !== null && this.ctx.state === 'running';
  }

  async ensureStarted(master?: MasterSettings): Promise<boolean> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.buildMasterGraph(this.ctx);
      this.initialized = true;
    }

    if (master) {
      this.applyMasterSettings(master);
    }

    if (this.ctx.state === 'suspended') {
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
    this.masterGain.gain.value = 0.72;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.82;
    this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.timeData = new Float32Array(new ArrayBuffer(this.analyser.fftSize));

    // Reverb send
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createImpulseResponse(ctx, 2.9, 2.4);
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0.34;

    // Delay send
    this.delayNode = ctx.createDelay(1.2);
    this.delayNode.delayTime.value = 0.28;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.38;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.16;

    // Routing: drive -> filter -> dry/reverb/delay -> masterGain -> compressor -> analyser -> speakers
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

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  private createImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        channel[i] = (Math.random() * 2 - 1) * env * 0.65;
      }
    }
    return impulse;
  }

  private pitchFactor(overridePitch?: number): number {
    const ref = overridePitch ?? this.masterSettings?.referencePitch ?? 440;
    return ref / 440;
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

    const drive = settings.drive ?? 0.08;
    if (Math.abs(drive - this.lastDrive) > 0.01) {
      this.driveShaper.curve = makeDriveCurve(drive);
      this.lastDrive = drive;
    }
  }

  private getInputNode(): AudioNode | null {
    return this.driveShaper ?? this.masterFilter;
  }

  /** Triggers a plucked note for a given string configuration and velocity (0.1..1). */
  pluck(string: StringConfig, velocity = 0.85, master?: MasterSettings): void {
    if (string.muted) return;
    if (master && master !== this.masterSettings) {
      this.applyMasterSettings(master);
    }
    if (!this.ctx || !this.getInputNode()) return;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const scaledFreq = Math.min(20000, Math.max(20, string.frequency * this.pitchFactor()));
    const effective = { ...string, frequency: scaledFreq };
    const clampedVel = Math.min(1, Math.max(0.12, velocity));

    if (effective.waveform === 'karplus') {
      this.playKarplusPluck(effective, clampedVel);
    } else if (effective.waveform === 'harmonic') {
      this.playHarmonicPluck(effective, clampedVel);
    } else {
      this.playOscillatorPluck(effective, clampedVel);
    }
  }

  /** Lightweight trigger used by the built-in auto-play audio tracks. */
  playAutoNote(opts: {
    frequency: number;
    velocity: number;
    duration: number;
    waveform: 'karplus' | 'harmonic' | 'sine' | 'triangle' | 'sawtooth';
    pan?: number;
    volume?: number;
    referencePitch?: number;
  }): void {
    if (!this.ctx || !this.getInputNode()) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const freq = Math.min(20000, Math.max(20, opts.frequency * this.pitchFactor(opts.referencePitch)));
    const temp: StringConfig = {
      id: 'auto',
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
      damping: 0.3,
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

  /** Starts/switches a subtle procedural ambience layer ('rain' | 'wind' | 'none'). */
  setAmbience(type: 'rain' | 'wind' | 'none', volume = 0.08): void {
    if (!this.ctx || !this.masterGain) return;
    if (type === 'none') {
      this.stopAmbience();
      return;
    }
    if (this.ambience && this.ambience.type === type) {
      this.ambience.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.25);
      return;
    }
    this.stopAmbience();

    const ctx = this.ctx;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.08) * 0.8;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (type === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.45;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.7;
    }

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.8);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(now);

    this.ambience = { source, filter, gain, type };
  }

  stopAmbience(): void {
    if (!this.ambience || !this.ctx) return;
    const active = this.ambience;
    this.ambience = null;
    const now = this.ctx.currentTime;
    active.gain.gain.cancelScheduledValues(now);
    active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value), now);
    active.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    window.setTimeout(() => {
      try {
        active.source.stop();
        active.source.disconnect();
      } catch {
        // already stopped
      }
      active.filter.disconnect();
      active.gain.disconnect();
    }, 420);
  }

  private playKarplusPluck(string: StringConfig, velocity: number): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    const ctx = this.ctx;
    const sampleRate = ctx.sampleRate;
    const freq = Math.min(sampleRate / 4, Math.max(20, string.frequency));
    const duration = Math.min(string.decay, 8);
    const totalSamples = Math.floor(sampleRate * duration);
    const period = Math.max(2, Math.round(sampleRate / freq));

    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const output = buffer.getChannelData(0);

    const ring = new Float32Array(period);
    const brightness = 0.25 + string.harmonics * 0.75;
    let prevNoise = 0;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      prevNoise = prevNoise * (1 - brightness) + white * brightness;
      ring[i] = prevNoise;
    }

    const baseDecay = Math.pow(0.002, 1 / Math.max(2, duration * freq));
    const dampingBlend = 0.5 - string.damping * 0.12;
    const feedback = Math.min(0.9992, Math.max(0.92, baseDecay));

    let ptr = 0;
    for (let i = 0; i < totalSamples; i++) {
      const current = ring[ptr];
      const next = ring[(ptr + 1) % period];
      const filtered = (current * (1 - dampingBlend) + next * dampingBlend) * feedback;
      ring[ptr] = filtered;
      output[i] = current;
      ptr = (ptr + 1) % period;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(20000, Math.max(250, freq * (4 + (1 - string.damping) * 14)));

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const level = Math.min(0.95, string.volume * velocity * 0.55);
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(input);

    source.start(now);
    source.stop(now + duration + 0.05);
  }

  private playHarmonicPluck(string: StringConfig, velocity: number): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = Math.min(string.decay, 9);

    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;
    panner.connect(input);

    const masterStrGain = ctx.createGain();
    const level = Math.min(0.7, string.volume * velocity * 0.34);
    masterStrGain.gain.setValueAtTime(0.0001, now);
    masterStrGain.gain.linearRampToValueAtTime(level, now + 0.008);
    masterStrGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    masterStrGain.connect(panner);

    const partials = [1, 2, 3, 4, 5, 6];
    for (let i = 0; i < partials.length; i++) {
      const ratio = partials[i];
      const freq = string.frequency * ratio;
      if (freq > ctx.sampleRate / 2.2) break;

      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      const pGain = ctx.createGain();
      const partialAmp = i === 0 ? 1 : string.harmonics / Math.pow(ratio, 1.35);
      pGain.gain.setValueAtTime(Math.max(0.0001, partialAmp * 0.65), now);
      const partialDecay = Math.max(0.18, duration / (1 + i * (0.28 + string.damping * 0.65)));
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + partialDecay);

      osc.connect(pGain);
      pGain.connect(masterStrGain);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }
  }

  private playOscillatorPluck(string: StringConfig, velocity: number): void {
    const input = this.getInputNode();
    if (!this.ctx || !input) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const duration = Math.min(string.decay, 9);

    const osc = ctx.createOscillator();
    osc.type = string.waveform as OscillatorType;
    osc.frequency.setValueAtTime(string.frequency, now);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(Math.min(ctx.sampleRate / 2.2, string.frequency * 2), now);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = string.harmonics * 0.25;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = Math.min(
      20000,
      Math.max(180, string.frequency * (5 + (1 - string.damping) * 14)),
    );
    filter.frequency.setValueAtTime(peakCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(120, string.frequency * (1.4 + (1 - string.damping) * 2.4)),
      now + duration * 0.75,
    );

    const gain = ctx.createGain();
    const level = Math.min(0.85, string.volume * velocity * 0.36);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const panner = ctx.createStereoPanner();
    panner.pan.value = string.pan;

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(input);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.05);
    overtone.stop(now + duration + 0.05);
  }

  /** Keeps continuous sustain/drone voices synchronized with the active strings list. */
  syncDrones(strings: StringConfig[]): void {
    if (!this.ctx || !this.getInputNode()) return;
    const anySolo = strings.some((s) => s.solo);
    const activeIds = new Set<string>();

    for (const s of strings) {
      const audible = s.sustain && !s.muted && (!anySolo || s.solo);
      if (!audible) continue;
      activeIds.add(s.id);

      const existing = this.drones.get(s.id);
      if (existing) {
        this.updateDroneVoice(existing, s);
      } else {
        this.drones.set(s.id, this.createDroneVoice(s));
      }
    }

    for (const [id, voice] of this.drones.entries()) {
      if (!activeIds.has(id)) {
        this.disposeDroneVoice(voice);
        this.drones.delete(id);
      }
    }
  }

  private createDroneVoice(s: StringConfig): DroneVoice {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const input = this.getInputNode()!;
    const freq = Math.min(20000, Math.max(20, s.frequency * this.pitchFactor()));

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

    return {
      oscillators: [osc1, osc2],
      gains: [gain1, gain2],
      filter,
      panner,
      output,
    };
  }

  private updateDroneVoice(voice: DroneVoice, s: StringConfig): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const freq = Math.min(20000, Math.max(20, s.frequency * this.pitchFactor()));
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

  private disposeDroneVoice(voice: DroneVoice): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    voice.output.gain.cancelScheduledValues(now);
    voice.output.gain.setValueAtTime(Math.max(0.0001, voice.output.gain.value), now);
    voice.output.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    window.setTimeout(() => {
      for (const osc of voice.oscillators) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore already stopped
        }
      }
      voice.output.disconnect();
      voice.panner.disconnect();
      voice.filter.disconnect();
    }, 240);
  }

  stopAllDrones(): void {
    for (const voice of this.drones.values()) {
      this.disposeDroneVoice(voice);
    }
    this.drones.clear();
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
