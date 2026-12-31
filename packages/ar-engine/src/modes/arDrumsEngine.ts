import { DRUM_PADS, type DrumPadId } from '@sounde/shared';
import type { TrackingHandSnapshot } from '../HandTrackingController.js';
import { velocityCurve } from '../geometry.js';

export interface ArDrumHitEvent {
  padId: DrumPadId;
  label: string;
  shortLabel: string;
  color: string;
  velocity: number;
}

/**
 * Pure, React-free virtual drumstick hit detection engine.
 */
export class ArDrumsEngine {
  private prevTips: Array<{ x: number; y: number; ts: number } | null> = [null, null];
  private lastHitMap = new Map<string, number>();
  private energyMap: Record<string, number> = {};
  private stickExtension = 0.55;
  private mutedPads = new Set<DrumPadId>();

  setStickExtension(extension: number): void {
    this.stickExtension = Math.min(1.1, Math.max(0.25, extension));
  }

  togglePadMute(padId: DrumPadId): boolean {
    if (this.mutedPads.has(padId)) {
      this.mutedPads.delete(padId);
      return false;
    }
    this.mutedPads.add(padId);
    return true;
  }

  isPadMuted(padId: DrumPadId): boolean {
    return this.mutedPads.has(padId);
  }

  getPadEnergy(padId: string): number {
    return this.energyMap[padId] ?? 0;
  }

  resetEnergy(): void {
    this.energyMap = {};
    this.lastHitMap.clear();
  }

  stepDecay(dtSec: number): void {
    const factor = Math.exp(-dtSec * 6);
    for (const key of Object.keys(this.energyMap)) {
      this.energyMap[key] = (this.energyMap[key] ?? 0) * factor;
    }
  }

  processHands(hands: TrackingHandSnapshot[], nowMs: number): ArDrumHitEvent[] {
    const hits: ArDrumHitEvent[] = [];
    for (let h = hands.length; h < 2; h++) this.prevTips[h] = null;

    for (let h = 0; h < hands.length; h++) {
      const hand = hands[h];
      const wx = 1 - hand.landmarks[0].x;
      const wy = hand.landmarks[0].y;
      const ix = 1 - hand.indexTip.x;
      const iy = hand.indexTip.y;
      const tipX = ix + (ix - wx) * this.stickExtension;
      const tipY = iy + (iy - wy) * this.stickExtension;
      const prev = this.prevTips[h];
      this.prevTips[h] = { x: tipX, y: tipY, ts: nowMs };

      if (!prev || nowMs - prev.ts <= 0 || nowMs - prev.ts >= 220) continue;
      const dtSec = (nowMs - prev.ts) / 1000;
      const speed = Math.hypot(tipX - prev.x, tipY - prev.y) / dtSec;
      if (speed < 0.25) continue;
      const velocity = velocityCurve(speed, 2.2);

      for (const pad of DRUM_PADS) {
        if (this.mutedPads.has(pad.id)) continue;
        const distNow = Math.hypot(tipX - pad.x, tipY - pad.y);
        const distPrev = Math.hypot(prev.x - pad.x, prev.y - pad.y);
        if (distNow <= pad.radius && distPrev > pad.radius * 0.8) {
          const last = this.lastHitMap.get(pad.id) ?? 0;
          if (nowMs - last > 95) {
            this.lastHitMap.set(pad.id, nowMs);
            this.energyMap[pad.id] = 1;
            hits.push({
              padId: pad.id,
              label: pad.label,
              shortLabel: pad.shortLabel,
              color: pad.color,
              velocity,
            });
          }
        }
      }
    }

    return hits;
  }
}
