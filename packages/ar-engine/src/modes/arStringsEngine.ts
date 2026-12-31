import {
  buildScaleTable,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  type MasterSettings,
} from '@sounde/shared';
import type { TrackingHandSnapshot } from '../HandTrackingController.js';
import { segmentsIntersect, velocityCurve } from '../geometry.js';
import { getPinchMidpoint } from '../pinchStateMachine.js';

export interface AirString {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  frequency: number;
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
  | { type: 'muted'; stringId: string }
  | { type: 'cleared' };

/**
 * Pure, React-free spatial engine for creating and plucking neon strings in mid-air.
 */
export class ArStringsEngine {
  private strings: AirString[] = [];
  private preview: AirStringPreview | null = null;
  private wasDualPinch = false;
  private prevTips: Array<{ x: number; y: number; ts: number } | null> = [null, null];
  private lastHitMap = new Map<string, number>();

  getStrings(): readonly AirString[] {
    return this.strings;
  }

  getPreview(): AirStringPreview | null {
    return this.preview;
  }

  clear(): ArStringsEvent {
    this.strings = [];
    this.preview = null;
    this.lastHitMap.clear();
    return { type: 'cleared' };
  }

  stepDecay(dtSec: number, sustain: boolean): void {
    const decayRate = sustain ? 0.55 : 1.4;
    for (const s of this.strings) {
      s.phase += dtSec * 32;
      s.energy *= Math.exp(-dtSec * decayRate);
      if (s.energy < 0.01) s.energy = 0;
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
      const m0 = getPinchMidpoint(hands[0].landmarks);
      const m1 = getPinchMidpoint(hands[1].landmarks);
      const a = { x: 1 - m0.x, y: m0.y };
      const b = { x: 1 - m1.x, y: m1.y };
      const len = Math.hypot(b.x - a.x, b.y - a.y);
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
    } else if (this.wasDualPinch && this.preview) {
      const p = this.preview;
      if (p.valid) {
        const created: AirString = {
          id: `ar-${Date.now()}-${this.strings.length}`,
          x1: p.x1,
          y1: p.y1,
          x2: p.x2,
          y2: p.y2,
          frequency: p.frequency,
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
      this.preview = null;
      this.wasDualPinch = false;
    } else {
      this.preview = null;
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
