/**
 * Sounde Studio — Fixed 24-voice Karplus-Strong AudioWorkletProcessor
 * Zero-allocation audio-thread synthesis with:
 * - Pre-allocated Float32Array ring buffers covering down to < 20 Hz at 48 kHz
 * - Correct writePtr = intPeriod initialization (zero startup latency, no stale reads)
 * - DC-offset removal on excitation burst for centered low-frequency oscillation
 * - Intelligent voice stealing (lowest-energy active voice)
 * - Fractional delay interpolation for smooth live vibrato / pitch bend
 * - Progressive damping control for open-palm AR muting
 */

const VOICE_COUNT = 24;
const MAX_RING_SIZE = 2800; // Covers 17 Hz @ 48 kHz

class KarplusStrongProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.voices = new Array(VOICE_COUNT);
    for (let i = 0; i < VOICE_COUNT; i++) {
      this.voices[i] = {
        active: false,
        stringId: '',
        ring: new Float32Array(MAX_RING_SIZE),
        period: 120,
        basePeriod: 120,
        writePtr: 120,
        feedback: 0.996,
        damping: 0.42,
        extraMuteDamping: 0,
        gain: 0.5,
        panL: 0.707,
        panR: 0.707,
        energy: 0,
        prevSample: 0,
        age: 0,
        fadeOut: 1,
        fadingOut: false,
        fadeInSamples: 0,
      };
    }
    this.sampleCounter = 0;
    this.port.onmessage = (event) => this.handleMessage(event.data);
  }

  handleMessage(msg) {
    if (!msg || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'pluck':
        this.triggerPluck(msg);
        break;
      case 'mute':
        this.applyMute(msg.stringId, msg.amount ?? 0.85);
        break;
      case 'bend':
        this.applyBend(msg.stringId, msg.semitones ?? 0);
        break;
      case 'stopAll':
        this.stopAll();
        break;
      default:
        break;
    }
  }

  selectVoice(stringId) {
    // 1. Prefer an inactive voice
    for (let i = 0; i < VOICE_COUNT; i++) {
      if (!this.voices[i].active) return this.voices[i];
    }
    // 2. Reuse the same string if already ringing (natural re-pluck)
    for (let i = 0; i < VOICE_COUNT; i++) {
      if (this.voices[i].stringId === stringId) return this.voices[i];
    }
    // 3. Intelligent voice stealing: pick quietest / oldest active voice
    let quietest = this.voices[0];
    let minScore = quietest.energy * 10 + 1 / Math.max(1, this.sampleCounter - quietest.age);
    for (let i = 1; i < VOICE_COUNT; i++) {
      const v = this.voices[i];
      const score = v.energy * 10 + 1 / Math.max(1, this.sampleCounter - v.age);
      if (score < minScore) {
        minScore = score;
        quietest = v;
      }
    }
    return quietest;
  }

  triggerPluck(msg) {
    const freq = Math.max(20, Math.min(sampleRate * 0.42, Number(msg.frequency) || 220));
    const velocity = Math.max(0.08, Math.min(1.0, Number(msg.velocity) || 0.8));
    const curvedVel = Math.pow(velocity, 0.7);
    const decaySec = Math.max(0.25, Math.min(12.0, Number(msg.decay) || 3.5));
    const damping = Math.max(0, Math.min(0.95, Number(msg.damping) || 0.28));
    const harmonics = Math.max(0, Math.min(1, Number(msg.harmonics) || 0.65));
    const volume = Math.max(0, Math.min(1, Number(msg.volume) || 0.72));
    const pan = Math.max(-1, Math.min(1, Number(msg.pan) || 0));

    const period = Math.max(2.1, Math.min(MAX_RING_SIZE - 4, sampleRate / freq));
    const intPeriod = Math.ceil(period);
    const voice = this.selectVoice(msg.stringId || '');

    // Pre-shape noise burst brightness directly by velocity + harmonics
    const brightness = Math.min(0.98, Math.max(0.12, harmonics * 0.6 + curvedVel * 0.42));
    const ring = voice.ring;
    let prev = 0;
    let sum = 0;
    for (let i = 0; i < intPeriod; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * (1 - brightness) + white * brightness;
      ring[i] = prev;
      sum += prev;
    }

    // Remove DC offset so bass strings oscillate symmetrically without drift
    const mean = sum / intPeriod;
    for (let i = 0; i < intPeriod; i++) {
      ring[i] -= mean;
    }

    // Guard samples just past intPeriod for clean fractional interpolation
    for (let i = intPeriod; i < Math.min(MAX_RING_SIZE, intPeriod + 4); i++) {
      ring[i] = ring[i % intPeriod];
    }

    // Apply 16-sample anti-click fade-in if stealing an already ringing voice
    voice.fadeInSamples = voice.active ? 16 : 0;

    // Per-period decay coefficient so low bass and bright highs decay naturally
    const baseFeedback = Math.pow(0.001, 1 / Math.max(2, decaySec * freq));

    voice.active = true;
    voice.stringId = msg.stringId || '';
    voice.period = period;
    voice.basePeriod = period;
    // Start writePtr at intPeriod so first read (wp - intP = 0) hits ring[0] with zero latency
    voice.writePtr = intPeriod % MAX_RING_SIZE;
    voice.feedback = Math.min(0.99945, Math.max(0.92, baseFeedback));
    // Expanded damping range for clear nylon-warm to steel-bright expression
    voice.damping = 0.5 - damping * 0.34;
    voice.extraMuteDamping = 0;
    voice.gain = volume * curvedVel * 0.55;

    // Equal-power stereo panning
    const angle = (pan + 1) * (Math.PI * 0.25);
    voice.panL = Math.cos(angle);
    voice.panR = Math.sin(angle);
    voice.energy = curvedVel;
    voice.prevSample = ring[intPeriod - 1];
    voice.age = this.sampleCounter;
    voice.fadeOut = 1;
    voice.fadingOut = false;
  }

  applyMute(stringId, amount) {
    const clamped = Math.max(0, Math.min(1, Number(amount) || 0.85));
    for (let i = 0; i < VOICE_COUNT; i++) {
      const v = this.voices[i];
      if (!v.active) continue;
      if (!stringId || v.stringId === stringId) {
        v.extraMuteDamping = Math.max(v.extraMuteDamping, clamped);
      }
    }
  }

  applyBend(stringId, semitones) {
    const clamped = Math.max(-2, Math.min(2, Number(semitones) || 0));
    const ratio = Math.pow(2, -clamped / 12);
    for (let i = 0; i < VOICE_COUNT; i++) {
      const v = this.voices[i];
      if (!v.active) continue;
      if (!stringId || v.stringId === stringId) {
        v.period = Math.max(2.1, Math.min(MAX_RING_SIZE - 4, v.basePeriod * ratio));
      }
    }
  }

  stopAll() {
    for (let i = 0; i < VOICE_COUNT; i++) {
      if (this.voices[i].active) {
        this.voices[i].fadingOut = true;
      }
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const frames = outL.length;

    outL.fill(0);
    if (outR !== outL) outR.fill(0);

    for (let vIdx = 0; vIdx < VOICE_COUNT; vIdx++) {
      const v = this.voices[vIdx];
      if (!v.active) continue;

      const ring = v.ring;
      let wp = v.writePtr;
      let prev = v.prevSample;
      const period = v.period;
      const intP = Math.floor(period);
      const frac = period - intP;
      const damp = v.damping;
      const extraMute = v.extraMuteDamping;
      const fb = extraMute > 0 ? v.feedback * (1 - extraMute * 0.045) : v.feedback;
      const gainL = v.gain * v.panL;
      const gainR = v.gain * v.panR;
      let peak = 0;

      for (let i = 0; i < frames; i++) {
        let r0 = wp - intP;
        if (r0 < 0) r0 += MAX_RING_SIZE;
        let r1 = r0 - 1;
        if (r1 < 0) r1 += MAX_RING_SIZE;

        const sample = ring[r0] * (1 - frac) + ring[r1] * frac;
        const filtered = (sample * (1 - damp) + prev * damp) * fb;
        prev = sample;
        ring[wp] = filtered;
        wp++;
        if (wp >= MAX_RING_SIZE) wp = 0;

        let outSample = sample;
        if (v.fadeInSamples > 0) {
          outSample *= 1 - v.fadeInSamples / 16;
          v.fadeInSamples--;
        }
        if (v.fadingOut) {
          v.fadeOut *= 0.985;
          outSample *= v.fadeOut;
          if (v.fadeOut < 0.001) {
            v.active = false;
            v.fadingOut = false;
            break;
          }
        }

        const absVal = outSample < 0 ? -outSample : outSample;
        if (absVal > peak) peak = absVal;

        outL[i] += outSample * gainL;
        if (outR !== outL) {
          outR[i] += outSample * gainR;
        }
      }

      v.writePtr = wp;
      v.prevSample = prev;
      v.energy = v.energy * 0.92 + peak * 0.08;

      if (v.energy < 0.00018 && peak < 0.00018) {
        v.active = false;
        v.energy = 0;
        v.extraMuteDamping = 0;
      }
    }

    this.sampleCounter += frames;
    return true;
  }
}

registerProcessor('karplus-strong-processor', KarplusStrongProcessor);
