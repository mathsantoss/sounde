import { frequencyToNeonHex } from '@sounde/shared';
import type { TrackingHandSnapshot } from '../HandTrackingController.js';
import { landmarkDistance } from '../pinchStateMachine.js';

export type ArChordVoicing = 'Major' | 'Minor' | 'Maj7' | 'Dom7';

export const SCALE_DEGREE_FREQS = [220.0, 246.94, 277.18, 293.66, 329.63, 369.99, 415.3] as const;
export const SCALE_DEGREE_NAMES = ['A (I)', 'B (II)', 'C# (III)', 'D (IV)', 'E (V)', 'F# (VI)', 'G# (VII)'] as const;

export interface ArChordEvent {
  degreeIndex: number;
  name: string;
  voicing: ArChordVoicing;
  octaveMult: number;
  rootFrequency: number;
  frequencies: number[];
  color: string;
}

const VOICING_INTERVALS: Record<ArChordVoicing, number[]> = {
  Major: [0, 4, 7],
  Minor: [0, 3, 7],
  Maj7: [0, 4, 7, 11],
  Dom7: [0, 4, 7, 10],
};

export function countExtendedFingers(landmarks: Array<{ x: number; y: number }>): number {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  let count = 0;
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  for (let i = 0; i < tips.length; i++) {
    if (
      landmarkDistance(landmarks[tips[i]], wrist) >
      landmarkDistance(landmarks[pips[i]], wrist) * 1.16
    ) {
      count++;
    }
  }
  if (
    landmarkDistance(landmarks[4], landmarks[17]) >
    landmarkDistance(landmarks[3], landmarks[17]) * 1.12
  ) {
    count++;
  }
  return count;
}

/**
 * Pure, React-free gesture chord engine.
 * NEVER creates air strings: left hand picks scale degree, right hand picks voicing & octave.
 */
export class ArChordsEngine {
  private lastChordKey = '';
  private forcedVoicing: ArChordVoicing | null = null;
  private transposeSemitones = 0;

  setForcedVoicing(voicing: ArChordVoicing | null): void {
    this.forcedVoicing = voicing;
  }

  setTransposeSemitones(semitones: number): void {
    this.transposeSemitones = semitones;
  }

  reset(): void {
    this.lastChordKey = '';
  }

  processHands(hands: TrackingHandSnapshot[]): ArChordEvent | null {
    if (hands.length === 0) {
      this.lastChordKey = '';
      return null;
    }

    const left = hands[0];
    const right = hands[1] ?? null;
    const leftCount = countExtendedFingers(left.landmarks);
    if (leftCount < 1) {
      this.lastChordKey = '';
      return null;
    }

    const degIdx = Math.min(SCALE_DEGREE_FREQS.length - 1, Math.max(0, leftCount - 1));
    const rCount = right ? countExtendedFingers(right.landmarks) : 1;
    const autoVoicing: ArChordVoicing =
      rCount >= 4 ? 'Dom7' : rCount === 3 ? 'Maj7' : rCount === 2 ? 'Minor' : 'Major';
    const voicing = this.forcedVoicing ?? autoVoicing;
    const octaveMult = right && right.wristY < 0.42 ? 2 : 1;
    const chordKey = `${degIdx}-${voicing}-${octaveMult}-${this.transposeSemitones}`;

    if (chordKey === this.lastChordKey) return null;
    this.lastChordKey = chordKey;

    const transposeMult = Math.pow(2, this.transposeSemitones / 12);
    const rootFrequency = SCALE_DEGREE_FREQS[degIdx] * octaveMult * transposeMult;
    const intervals = VOICING_INTERVALS[voicing];
    const frequencies = intervals.map((semi) => rootFrequency * Math.pow(2, semi / 12));

    return {
      degreeIndex: degIdx,
      name: SCALE_DEGREE_NAMES[degIdx],
      voicing,
      octaveMult,
      rootFrequency,
      frequencies,
      color: frequencyToNeonHex(rootFrequency),
    };
  }
}
