export type ChordStyle =
  | 'triad'
  | 'major1stInv'
  | '7th'
  | '9th'
  | 'power'
  | 'maj7'
  | 'dom7'
  | 'sus2'
  | 'sus4'
  | 'add9'
  | 'dim';

export type ScaleQuality = 'major' | 'minor' | 'dorian' | 'lydian' | 'harmonicMinor';

export const KEY_ROOTS: Array<{ name: string; hz: number }> = [
  { name: 'C', hz: 130.81 },
  { name: 'C#', hz: 138.59 },
  { name: 'D', hz: 146.83 },
  { name: 'Eb', hz: 155.56 },
  { name: 'E', hz: 164.81 },
  { name: 'F', hz: 174.61 },
  { name: 'F#', hz: 185.0 },
  { name: 'G', hz: 196.0 },
  { name: 'Ab', hz: 207.65 },
  { name: 'A', hz: 220.0 },
  { name: 'Bb', hz: 233.08 },
  { name: 'B', hz: 246.94 },
];

export const ROMAN_DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
export const ROMAN_MINOR_DEGREES = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'] as const;
export const KEY_NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const KEY_SEMITONES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export const SCALE_INTERVAL_MAP: Record<ScaleQuality, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};

export const SCALE_MAJOR_DEGREES: Record<ScaleQuality, boolean[]> = {
  major: [true, false, false, true, true, false, false],
  minor: [false, false, true, false, false, true, true],
  dorian: [false, false, true, true, false, false, true],
  lydian: [true, true, false, false, true, false, false],
  harmonicMinor: [false, false, true, false, true, true, false],
};

export function chordNoteCount(style: ChordStyle): number {
  switch (style) {
    case '7th':
    case 'maj7':
    case 'dom7':
    case 'add9':
      return 4;
    case '9th':
      return 5;
    default:
      return 3;
  }
}

/**
 * Pure voice-leading helper: transposes each pitch of the target chord by
 * octaves (±12 semitones) so it sits as close as possible to the previous chord.
 */
export function applyVoiceLeading(prevFreqs: number[], nextFreqs: number[]): number[] {
  if (prevFreqs.length === 0 || nextFreqs.length === 0) return nextFreqs;
  const prevLogMean =
    prevFreqs.reduce((sum, f) => sum + Math.log2(Math.max(20, f)), 0) / prevFreqs.length;

  return nextFreqs.map((freq) => {
    const base = Math.max(20, freq);
    let best = base;
    let bestDist = Math.abs(Math.log2(base) - prevLogMean);
    for (const shift of [-2, -1, 1, 2]) {
      const candidate = base * Math.pow(2, shift);
      if (candidate < 95 || candidate > 1100) continue;
      const dist = Math.abs(Math.log2(candidate) - prevLogMean);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return Number(best.toFixed(2));
  });
}
