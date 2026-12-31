/**
 * Pinch gesture detector with hysteresis + cooldown to prevent accidental triggers,
 * plus open-palm detector for AR string muting.
 */

export interface PinchConfig {
  closeThreshold: number;
  releaseThreshold: number;
  cooldownMs: number;
}

export const DEFAULT_PINCH_CONFIG: PinchConfig = {
  closeThreshold: 0.04,
  releaseThreshold: 0.06,
  cooldownMs: 250,
};

export interface PinchUpdate {
  pinching: boolean;
  justPinched: boolean;
  justReleased: boolean;
  distance: number;
}

export class PinchStateMachine {
  private pinching = false;
  private lastReleaseMs = -Infinity;
  private readonly cfg: PinchConfig;

  constructor(cfg: PinchConfig = DEFAULT_PINCH_CONFIG) {
    this.cfg = cfg;
  }

  update(distance: number, nowMs: number): PinchUpdate {
    let justPinched = false;
    let justReleased = false;

    if (!this.pinching) {
      const cooledDown = nowMs - this.lastReleaseMs >= this.cfg.cooldownMs;
      if (cooledDown && distance < this.cfg.closeThreshold) {
        this.pinching = true;
        justPinched = true;
      }
    } else if (distance > this.cfg.releaseThreshold) {
      this.pinching = false;
      this.lastReleaseMs = nowMs;
      justReleased = true;
    }

    return {
      pinching: this.pinching,
      justPinched,
      justReleased,
      distance,
    };
  }

  isPinching(): boolean {
    return this.pinching;
  }

  reset(): void {
    this.pinching = false;
    this.lastReleaseMs = -Infinity;
  }
}

export function landmarkDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Returns true when a hand looks like an open palm (fingertips well extended from wrist). */
export function isOpenPalm(landmarks: Array<{ x: number; y: number }>): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  let extendedCount = 0;

  for (let i = 0; i < tips.length; i++) {
    const tipDist = landmarkDistance(landmarks[tips[i]], wrist);
    const pipDist = landmarkDistance(landmarks[pips[i]], wrist);
    if (tipDist > pipDist * 1.18) {
      extendedCount++;
    }
  }
  return extendedCount >= 4;
}

/** Returns true when all 4 main fingers are curled toward the palm (closed fist). */
export function isFist(landmarks: Array<{ x: number; y: number }>): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  let curledCount = 0;

  for (let i = 0; i < tips.length; i++) {
    const tipDist = landmarkDistance(landmarks[tips[i]], wrist);
    const pipDist = landmarkDistance(landmarks[pips[i]], wrist);
    if (tipDist < pipDist * 1.06) {
      curledCount++;
    }
  }
  return curledCount >= 4;
}

/** Returns true when index & middle fingers are extended while ring & pinky are curled ("V" sign). */
export function isPeaceSign(landmarks: Array<{ x: number; y: number }>): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const indexExt =
    landmarkDistance(landmarks[8], wrist) > landmarkDistance(landmarks[6], wrist) * 1.16;
  const middleExt =
    landmarkDistance(landmarks[12], wrist) > landmarkDistance(landmarks[10], wrist) * 1.16;
  const ringCurled =
    landmarkDistance(landmarks[16], wrist) < landmarkDistance(landmarks[14], wrist) * 1.12;
  const pinkyCurled =
    landmarkDistance(landmarks[20], wrist) < landmarkDistance(landmarks[18], wrist) * 1.12;
  return indexExt && middleExt && ringCurled && pinkyCurled;
}

/** Exact pinch midpoint between thumb tip (4) and index tip (8). */
export function getPinchMidpoint(
  landmarks: Array<{ x: number; y: number }>,
): { x: number; y: number } {
  if (landmarks.length < 9) return { x: 0.5, y: 0.5 };
  return {
    x: (landmarks[4].x + landmarks[8].x) * 0.5,
    y: (landmarks[4].y + landmarks[8].y) * 0.5,
  };
}

/** Tracks hold duration for dwell gestures (fist clear, peace menu toggle, hover button select). */
export class DwellTimer {
  private startMs: number | null = null;
  private activeKey: string | null = null;
  private triggered = false;

  update(
    active: boolean,
    key: string,
    nowMs: number,
    durationMs: number,
  ): { progress: number; triggered: boolean } {
    if (!active) {
      this.startMs = null;
      this.activeKey = null;
      this.triggered = false;
      return { progress: 0, triggered: false };
    }

    if (this.activeKey !== key || this.startMs === null) {
      this.activeKey = key;
      this.startMs = nowMs;
      this.triggered = false;
      return { progress: 0, triggered: false };
    }

    const elapsed = Math.max(0, nowMs - this.startMs);
    const progress = Math.min(1, elapsed / Math.max(1, durationMs));
    if (progress >= 1 && !this.triggered) {
      this.triggered = true;
      return { progress: 1, triggered: true };
    }
    return { progress, triggered: false };
  }

  reset(): void {
    this.startMs = null;
    this.activeKey = null;
    this.triggered = false;
  }
}
