import type { StringConfig } from '@sounde/shared';

export interface StringVibrationState {
  id: string;
  energy: number;
  phase: number;
  pluckPosition: number; // 0..1 along string
  lastPluckTime: number;
  harmonicBias: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

/**
 * Pure TypeScript standing-wave vibration simulator for neon strings.
 * Decoupled from Canvas and React.
 */
export class StringPhysics {
  private states = new Map<string, StringVibrationState>();
  public particles: SparkParticle[] = [];

  ensureState(id: string): StringVibrationState {
    let state = this.states.get(id);
    if (!state) {
      state = {
        id,
        energy: 0,
        phase: Math.random() * Math.PI * 2,
        pluckPosition: 0.5,
        lastPluckTime: 0,
        harmonicBias: 0.5,
      };
      this.states.set(id, state);
    }
    return state;
  }

  pluck(
    string: StringConfig,
    velocity = 0.85,
    pluckPosition = 0.5,
    origin?: { x: number; y: number; color: string },
  ): void {
    const state = this.ensureState(string.id);
    state.energy = Math.min(1.6, Math.max(state.energy * 0.45 + velocity, velocity));
    state.pluckPosition = Math.min(0.92, Math.max(0.08, pluckPosition));
    state.lastPluckTime = performance.now();
    state.harmonicBias = string.harmonics;

    if (origin) {
      const count = Math.round(5 + velocity * 7);
      for (let i = 0; i < count; i++) {
        const angle = (Math.random() - 0.5) * Math.PI * 1.4 - Math.PI / 2;
        const speed = 30 + Math.random() * 140 * velocity;
        this.particles.push({
          x: origin.x,
          y: origin.y,
          vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1) * 0.65,
          vy: Math.sin(angle) * speed,
          life: 1,
          maxLife: 0.36 + Math.random() * 0.34,
          size: 1.4 + Math.random() * 2.2,
          color: origin.color,
        });
      }
      if (this.particles.length > 110) {
        this.particles.splice(0, this.particles.length - 110);
      }
    }
  }

  step(dt: number, strings: StringConfig[]): void {
    const activeIds = new Set(strings.map((s) => s.id));
    for (const id of this.states.keys()) {
      if (!activeIds.has(id)) {
        this.states.delete(id);
      }
    }

    for (const s of strings) {
      const state = this.ensureState(s.id);
      // Visual angular frequency scaled smoothly so low & high pitches look evocative without aliasing
      const visualSpeed = 14 + Math.log2(Math.max(20, s.frequency) / 20) * 7.2;
      state.phase += visualSpeed * dt;

      if (s.sustain && !s.muted) {
        const target = 0.34 + s.volume * 0.25;
        state.energy += (target - state.energy) * Math.min(1, dt * 4);
      } else {
        const decayRate = 1 / Math.max(0.25, s.decay * 0.68);
        state.energy *= Math.exp(-decayRate * dt * 2.1);
        if (state.energy < 0.004) state.energy = 0;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 45 * dt; // subtle gravity
      p.vx *= 0.96;
      p.life -= dt / p.maxLife;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  /** Computes vertical displacement at normalized position u in [0, 1]. */
  sampleDisplacement(s: StringConfig, u: number, maxAmplitude: number): number {
    const state = this.ensureState(s.id);
    if (state.energy <= 0.001) return 0;

    const env = Math.sin(Math.PI * u);
    const fundamental = Math.sin(state.phase) * env;
    const h2 = Math.sin(Math.PI * 2 * u) * Math.sin(state.phase * 1.98) * (0.34 * state.harmonicBias);
    const h3 = Math.sin(Math.PI * 3 * u) * Math.sin(state.phase * 2.94) * (0.2 * state.harmonicBias);
    const h4 = Math.sin(Math.PI * 4 * u) * Math.sin(state.phase * 3.92) * (0.12 * state.harmonicBias);

    // Slight pluck-point skew for realism
    const pluckSkew = Math.sin(Math.PI * state.pluckPosition * 1.2);
    return (fundamental + (h2 + h3 + h4) * pluckSkew) * state.energy * maxAmplitude;
  }

  /** Gently excites harmonically related strings (2x, 3x, 0.5x) for organic resonance. */
  exciteSympathetic(source: StringConfig, allStrings: StringConfig[], velocity: number): void {
    const f0 = source.frequency;
    for (let i = 0; i < allStrings.length; i++) {
      const other = allStrings[i];
      if (other.id === source.id || other.muted) continue;
      const ratio = other.frequency > f0 ? other.frequency / f0 : f0 / other.frequency;
      const nearestInt = Math.round(ratio);
      if (nearestInt >= 2 && nearestInt <= 3 && Math.abs(ratio - nearestInt) < 0.045) {
        const s = this.ensureState(other.id);
        s.energy = Math.min(1.2, s.energy + velocity * (0.2 / nearestInt));
      }
    }
  }

  getState(id: string): StringVibrationState {
    return this.ensureState(id);
  }
}
