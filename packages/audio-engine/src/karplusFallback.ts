import type { StringConfig } from '@sounde/shared';

const MAX_CACHE_ENTRIES = 64;

/**
 * Fallback LRU-cached AudioBuffer Karplus-Strong synthesizer.
 * Used only when AudioWorklet is unavailable.
 */
export class KarplusFallbackCache {
  private cache = new Map<string, AudioBuffer>();

  getOrBuild(ctx: AudioContext, string: StringConfig, maxDuration: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const freq = Math.min(sampleRate / 4, Math.max(20, string.frequency));
    const duration = Math.min(string.decay, maxDuration);

    const key = `${sampleRate}:${Math.round(freq * 2)}:${duration.toFixed(1)}:${Math.round(
      string.damping * 20,
    )}:${Math.round(string.harmonics * 20)}`;

    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }

    const totalSamples = Math.floor(sampleRate * duration);
    const period = Math.max(2, Math.round(sampleRate / freq));
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const output = buffer.getChannelData(0);

    const ring = new Float32Array(period);
    const brightness = 0.25 + string.harmonics * 0.75;
    let prevNoise = 0;
    let sum = 0;
    for (let i = 0; i < period; i++) {
      const white = Math.random() * 2 - 1;
      prevNoise = prevNoise * (1 - brightness) + white * brightness;
      ring[i] = prevNoise;
      sum += prevNoise;
    }
    // Remove DC offset for clean low-frequency symmetry
    const mean = sum / period;
    for (let i = 0; i < period; i++) {
      ring[i] -= mean;
    }

    const baseDecay = Math.pow(0.002, 1 / Math.max(2, duration * freq));
    const dampingBlend = 0.5 - string.damping * 0.3;
    const feedback = Math.min(0.9992, Math.max(0.92, baseDecay));

    let ptr = 0;
    for (let i = 0; i < totalSamples; i++) {
      const current = ring[ptr];
      const nextPtr = ptr + 1 === period ? 0 : ptr + 1;
      const filtered = (current * (1 - dampingBlend) + ring[nextPtr] * dampingBlend) * feedback;
      ring[ptr] = filtered;
      output[i] = current;
      ptr = nextPtr;
    }

    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) {
        this.cache.delete(oldest);
      }
    }
    this.cache.set(key, buffer);
    return buffer;
  }
}
