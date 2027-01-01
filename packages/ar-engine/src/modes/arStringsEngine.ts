import {
  buildScaleTable,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  type MasterSettings,
} from '@sounde/shared';
import type { TrackingHandSnapshot } from '../HandTrackingController.js';
import { segmentsIntersect, velocityCurve } from '../geometry.js';
import { getThreeFingerPinchMidpoint } from '../pinchStateMachine.js';

export type StringPresetLayout = 'horizontal' | 'vertical' | 'diagonal' | 'columns';

export interface PresetStringFrequency {
  label: string;
  frequency: number;
}

export interface AirString {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  frequency: number;
  baseFrequency: number;
  baseLength: number;
  bendSemitones: number;
  noteLabel: string;
  color: string;
  energy: number;
  phase: number;
  createdAtMs: number;
}

export interface AirStringPreview {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  frequency: number;
  noteLabel: string;
  valid: boolean;
  color: string;
}

export type ArStringsEvent =
  | { type: 'created'; string: AirString; velocity: number }
  | { type: 'plucked'; string: AirString; velocity: number }
  | { type: 'bent'; string: AirString; semitones: number }
  | { type: 'muted'; stringId: string }
  | { type: 'cleared' };

/**
 * Pure, React-free spatial engine for creating, bending, and plucking neon strings
 * in mid-air (hand tracking) or directly via pointer/touch fallback.
 */
export class ArStringsEngine {
  private strings: AirString[] = [];
  private preview: AirStringPreview | null = null;
  private wasDualPinch = false;
  private stretchingStringId: string | null = null;
  private prevTips: Array<{ x: number; y: number; ts: number } | null> = [null, null];
  private lastHitMap = new Map<string, number>();
  private nextId = 1;

  private createId(): string {
    return `ar-${this.nextId++}`;
  }

  getStrings(): readonly AirString[] {
    return this.strings;
  }

  getPreview(): AirStringPreview | null {
    return this.preview;
  }

  isStretchingActive(): boolean {
    return Boolean(this.preview) || this.stretchingStringId !== null;
  }

  clear(): ArStringsEvent {
    this.strings = [];
    this.preview = null;
    this.wasDualPinch = false;
    this.stretchingStringId = null;
    this.lastHitMap.clear();
    return { type: 'cleared' };
  }

  /**
   * Automatically spawns playable neon strings for a song preset (e.g. Runaway).
   * Longer strings correspond to lower pitches inside safe viewport margins.
   */
  loadPresetStrings(
    frequencies: PresetStringFrequency[],
    nowMs: number,
    options?: {
      layout?: StringPresetLayout;
      replace?: boolean;
      maxStrings?: number;
    },
  ): AirString[] {
    const layout = options?.layout ?? 'horizontal';
    const replace = options?.replace ?? true;
    const maxStrings = options?.maxStrings ?? 16;

    if (replace) {
      this.strings = [];
      this.lastHitMap.clear();
      this.stretchingStringId = null;
      this.preview = null;
    }

    const sorted = [...frequencies]
      .filter((f) => Number.isFinite(f.frequency) && f.frequency >= 20)
      .sort((a, b) => a.frequency - b.frequency)
      .slice(0, maxStrings);

    if (sorted.length === 0) return [];

    const minLog = Math.log2(sorted[0].frequency);
    const maxLog = Math.log2(sorted[sorted.length - 1].frequency);
    const logSpan = Math.max(0.01, maxLog - minLog);
    const count = sorted.length;

    const created: AirString[] = sorted.map((item, idx) => {
      const pitchNorm = (Math.log2(item.frequency) - minLog) / logSpan; // 0 = low, 1 = high
      const t = count === 1 ? 0.5 : idx / (count - 1);
      // Lower notes are visibly longer; higher notes are shorter
      const lengthScale = 0.72 - pitchNorm * 0.28;

      let x1: number;
      let y1: number;
      let x2: number;
      let y2: number;

      if (layout === 'columns') {
        // Two ergonomic columns: left = bass/lower notes, right = melody/higher notes
        const half = Math.ceil(count / 2);
        const isLeft = idx < half;
        const colIdx = isLeft ? idx : idx - half;
        const colCount = isLeft ? half : Math.max(1, count - half);
        const rowT = colCount === 1 ? 0.5 : colIdx / (colCount - 1);
        const y = 0.68 - rowT * 0.46; // bottom = lower, top = higher inside each column
        const xLeft = isLeft ? 0.09 : 0.56;
        const xRight = isLeft ? 0.44 : 0.91;
        const span = xRight - xLeft;
        const pad = span * pitchNorm * 0.14;
        x1 = xLeft + pad;
        x2 = xRight - pad;
        y1 = y;
        y2 = y;
      } else if (layout === 'vertical') {
        const x = 0.14 + t * 0.72;
        const cy = 0.46;
        const half = (lengthScale * 0.76) * 0.5;
        x1 = x;
        x2 = x;
        y1 = Math.max(0.14, cy - half);
        y2 = Math.min(0.76, cy + half);
      } else if (layout === 'diagonal') {
        const cy = 0.68 - t * 0.48;
        const halfX = lengthScale * 0.42;
        const tilt = (t - 0.5) * 0.12;
        x1 = Math.max(0.08, 0.5 - halfX);
        x2 = Math.min(0.92, 0.5 + halfX);
        y1 = Math.max(0.14, Math.min(0.76, cy + tilt));
        y2 = Math.max(0.14, Math.min(0.76, cy - tilt));
      } else {
        // Horizontal harp: low strings near bottom, high strings near top
        const y = 0.7 - t * 0.5;
        const halfX = lengthScale * 0.5;
        x1 = Math.max(0.1, 0.5 - halfX);
        x2 = Math.min(0.9, 0.5 + halfX);
        y1 = y;
        y2 = y;
      }

      const len = Math.max(0.08, Math.hypot(x2 - x1, y2 - y1));
      const str: AirString = {
        id: this.createId(),
        x1,
        y1,
        x2,
        y2,
        frequency: item.frequency,
        baseFrequency: item.frequency,
        baseLength: len,
        bendSemitones: 0,
        noteLabel: item.label || frequencyToNoteInfo(item.frequency).label,
        color: frequencyToNeonHex(item.frequency),
        energy: 0.35,
        phase: idx * 0.7,
        createdAtMs: nowMs - 400, // immediately playable
      };
      this.strings.push(str);
      return str;
    });

    while (this.strings.length > maxStrings) this.strings.shift();
    return created;
  }

  /** Direct pointer/touch pluck for mobile or mouse users without camera tracking. */
  pluckAtPoint(
    nx: number,
    ny: number,
    velocity = 0.86,
    nowMs = performance.now(),
    hitRadius = 0.055,
  ): ArStringsEvent | null {
    let best: AirString | null = null;
    let bestDist = hitRadius;
    for (const s of this.strings) {
      const d = pointToSegmentDistance(nx, ny, s.x1, s.y1, s.x2, s.y2);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (!best) return null;
    this.lastHitMap.set(best.id, nowMs);
    best.energy = Math.min(1.4, Math.max(0.75, velocity * 1.25));
    return { type: 'plucked', string: best, velocity };
  }

  /** Direct pointer/touch swipe across strings with velocity sensitivity. */
  handlePointerSwipe(
    prev: { x: number; y: number; ts: number },
    curr: { x: number; y: number; ts: number },
  ): ArStringsEvent[] {
    const dtSec = Math.max(0.008, (curr.ts - prev.ts) / 1000);
    const speedPerSec = Math.hypot(curr.x - prev.x, curr.y - prev.y) / dtSec;
    const vel = velocityCurve(speedPerSec, 1.8);
    const events: ArStringsEvent[] = [];

    for (const s of this.strings) {
      if (segmentsIntersect(prev.x, prev.y, curr.x, curr.y, s.x1, s.y1, s.x2, s.y2)) {
        const last = this.lastHitMap.get(s.id) ?? 0;
        if (curr.ts - last > 95) {
          this.lastHitMap.set(s.id, curr.ts);
          s.energy = Math.min(1.4, Math.max(0.72, vel * 1.25));
          events.push({ type: 'plucked', string: s, velocity: vel });
        }
      }
    }
    return events;
  }

  stepDecay(dtSec: number, sustain: boolean): void {
    const decayRate = sustain ? 0.55 : 1.4;
    for (const s of this.strings) {
      s.phase += dtSec * 32;
      s.energy *= Math.exp(-dtSec * decayRate);
      if (s.energy < 0.01) s.energy = 0;
      if (this.stretchingStringId !== s.id && Math.abs(s.bendSemitones) > 0.01) {
        s.bendSemitones *= Math.exp(-dtSec * 6.5);
        s.frequency = s.baseFrequency * Math.pow(2, s.bendSemitones / 12);
        if (Math.abs(s.bendSemitones) < 0.02) {
          s.bendSemitones = 0;
          s.frequency = s.baseFrequency;
        }
      }
    }
  }

  processHands(
    hands: TrackingHandSnapshot[],
    nowMs: number,
    snapScale: MasterSettings['snapScale'],
    maxStrings = 16,
  ): ArStringsEvent[] {
    const events: ArStringsEvent[] = [];
    for (let h = hands.length; h < 2; h++) this.prevTips[h] = null;

    const scaleTable = buildScaleTable(snapScale === 'free' ? 'hirajoshi' : snapScale, 48, 24);
    const freqFromLength = (normLen: number): number => {
      const t = Math.min(1, Math.max(0, (normLen - 0.1) / 0.72));
      const idx = Math.min(
        scaleTable.length - 1,
        Math.max(0, Math.round((1 - t) * (scaleTable.length - 1))),
      );
      return scaleTable[idx];
    };

    const dualPinch = hands.length >= 2 && hands[0].pinching && hands[1].pinching;
    if (dualPinch) {
      const m0 = getThreeFingerPinchMidpoint(hands[0].landmarks, hands[0].palmScale);
      const m1 = getThreeFingerPinchMidpoint(hands[1].landmarks, hands[1].palmScale);
      const a = { x: 1 - m0.x, y: m0.y };
      const b = { x: 1 - m1.x, y: m1.y };
      const len = Math.hypot(b.x - a.x, b.y - a.y);

      // If starting a dual-pinch near a ringing string, stretch it to bend pitch instead of creating a new one
      if (!this.wasDualPinch) {
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        let ringingNear: AirString | null = null;
        let bestDist = 0.14;
        for (const s of this.strings) {
          if (s.energy <= 0.08) continue;
          const d = pointToSegmentDistance(midX, midY, s.x1, s.y1, s.x2, s.y2);
          if (d < bestDist) {
            bestDist = d;
            ringingNear = s;
          }
        }
        this.stretchingStringId = ringingNear?.id ?? null;
      }

      if (this.stretchingStringId) {
        const target = this.strings.find((s) => s.id === this.stretchingStringId);
        if (target) {
          target.x1 = a.x;
          target.y1 = a.y;
          target.x2 = b.x;
          target.y2 = b.y;
          // Longer string -> lower pitch; shorter -> higher pitch
          const ratio = Math.max(0.4, Math.min(2.4, target.baseLength / Math.max(0.08, len)));
          const semitones = Math.max(-12, Math.min(12, 12 * Math.log2(ratio)));
          target.bendSemitones = semitones;
          target.frequency = target.baseFrequency * Math.pow(2, semitones / 12);
          target.energy = Math.max(target.energy, 0.45);
          this.preview = null;
          this.wasDualPinch = true;
          events.push({ type: 'bent', string: target, semitones });
          return events;
        }
      }

      const frequency = freqFromLength(len);
      const noteLabel = frequencyToNoteInfo(frequency).label;
      this.preview = {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        frequency,
        noteLabel,
        valid: len > 0.12,
        color: frequencyToNeonHex(frequency),
      };
      this.wasDualPinch = true;
    } else if (this.wasDualPinch) {
      if (this.stretchingStringId) {
        this.stretchingStringId = null;
      } else if (this.preview) {
        const p = this.preview;
        if (p.valid) {
          const baseLength = Math.max(0.08, Math.hypot(p.x2 - p.x1, p.y2 - p.y1));
          const created: AirString = {
            id: this.createId(),
            x1: p.x1,
            y1: p.y1,
            x2: p.x2,
            y2: p.y2,
            frequency: p.frequency,
            baseFrequency: p.frequency,
            baseLength,
            bendSemitones: 0,
            noteLabel: p.noteLabel,
            color: p.color,
            energy: 1.0,
            phase: 0,
            createdAtMs: nowMs,
          };
          this.strings.push(created);
          if (this.strings.length > maxStrings) this.strings.shift();
          events.push({ type: 'created', string: created, velocity: 0.72 });
        }
      }
      this.preview = null;
      this.wasDualPinch = false;
    } else {
      this.preview = null;
      this.stretchingStringId = null;
    }

    for (let h = 0; h < hands.length; h++) {
      const hand = hands[h];
      const tip = { x: 1 - hand.indexTip.x, y: hand.indexTip.y, ts: nowMs };
      const prev = this.prevTips[h];
      this.prevTips[h] = tip;

      if (hand.openPalm) {
        for (const s of this.strings) {
          const midY = (s.y1 + s.y2) * 0.5;
          if (Math.abs(tip.y - midY) < 0.08 && s.energy > 0.12) {
            s.energy *= 0.55;
            events.push({ type: 'muted', stringId: s.id });
          }
        }
        continue;
      }

      if (prev && !dualPinch && nowMs - prev.ts > 0 && nowMs - prev.ts < 220) {
        const dtSec = (nowMs - prev.ts) / 1000;
        const speedPerSec = Math.hypot(tip.x - prev.x, tip.y - prev.y) / dtSec;
        const vel = velocityCurve(speedPerSec, 1.8);
        for (const s of this.strings) {
          if (nowMs - s.createdAtMs < 320) continue;
          if (segmentsIntersect(prev.x, prev.y, tip.x, tip.y, s.x1, s.y1, s.x2, s.y2)) {
            const last = this.lastHitMap.get(s.id) ?? 0;
            if (nowMs - last > 120) {
              this.lastHitMap.set(s.id, nowMs);
              s.energy = Math.min(1.4, Math.max(0.75, vel * 1.25));
              events.push({ type: 'plucked', string: s, velocity: vel });
            }
          }
        }
      }
    }

    return events;
  }
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
