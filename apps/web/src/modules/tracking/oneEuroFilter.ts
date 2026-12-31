/**
 * Lightweight One Euro Filter (Casiez et al., 2012) for smoothing
 * hand tracking landmarks with minimal perceived latency.
 */

class LowPassFilter {
  private initialized = false;
  private lastRaw = 0;
  private lastFiltered = 0;

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.lastRaw = value;
      this.lastFiltered = value;
      return value;
    }
    const filtered = alpha * value + (1 - alpha) * this.lastFiltered;
    this.lastRaw = value;
    this.lastFiltered = filtered;
    return filtered;
  }

  hasLast(): boolean {
    return this.initialized;
  }

  lastRawValue(): number {
    return this.lastRaw;
  }

  reset(): void {
    this.initialized = false;
  }
}

export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private readonly xFilter = new LowPassFilter();
  private readonly dxFilter = new LowPassFilter();
  private lastTimeMs: number | null = null;

  constructor(minCutoff = 1.4, beta = 0.04, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dtSec: number): number {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / Math.max(1e-4, dtSec));
  }

  filter(value: number, timestampMs: number): number {
    if (this.lastTimeMs === null) {
      this.lastTimeMs = timestampMs;
      return this.xFilter.filter(value, 1);
    }
    const dtSec = Math.max(1e-3, (timestampMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = timestampMs;

    const dx = this.xFilter.hasLast() ? (value - this.xFilter.lastRawValue()) / dtSec : 0;
    const edx = this.dxFilter.filter(dx, this.alpha(this.dCutoff, dtSec));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, this.alpha(cutoff, dtSec));
  }

  reset(): void {
    this.lastTimeMs = null;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

export class HandLandmarkSmoother {
  private filters: Array<[OneEuroFilter, OneEuroFilter, OneEuroFilter]> = [];

  constructor(minCutoff = 1.5, beta = 0.06) {
    for (let i = 0; i < 21; i++) {
      this.filters.push([
        new OneEuroFilter(minCutoff, beta),
        new OneEuroFilter(minCutoff, beta),
        new OneEuroFilter(minCutoff, beta),
      ]);
    }
  }

  smooth(
    landmarks: Array<{ x: number; y: number; z?: number }>,
    timestampMs: number,
  ): Array<{ x: number; y: number; z: number }> {
    const count = Math.min(21, landmarks.length);
    const out: Array<{ x: number; y: number; z: number }> = new Array(count);
    for (let i = 0; i < count; i++) {
      const lm = landmarks[i];
      const [fx, fy, fz] = this.filters[i];
      out[i] = {
        x: fx.filter(lm.x, timestampMs),
        y: fy.filter(lm.y, timestampMs),
        z: fz.filter(lm.z ?? 0, timestampMs),
      };
    }
    return out;
  }

  reset(): void {
    for (const [fx, fy, fz] of this.filters) {
      fx.reset();
      fy.reset();
      fz.reset();
    }
  }
}
