import { MAX_FREQUENCY, MIN_FREQUENCY, SPECTRUM_BANDS, type SpectrumBand } from './schemas.js';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function clampFrequency(freq: number): number {
  return Math.min(MAX_FREQUENCY, Math.max(MIN_FREQUENCY, freq));
}

/** Maps a frequency (20Hz–20kHz) to a normalized logarithmic position [0, 1]. */
export function frequencyToLogNorm(freq: number): number {
  const clamped = clampFrequency(freq);
  return Math.log(clamped / MIN_FREQUENCY) / Math.log(MAX_FREQUENCY / MIN_FREQUENCY);
}

/** Maps a normalized logarithmic position [0, 1] back to Hz. */
export function logNormToFrequency(norm: number): number {
  const clamped = Math.min(1, Math.max(0, norm));
  return MIN_FREQUENCY * Math.pow(MAX_FREQUENCY / MIN_FREQUENCY, clamped);
}

/** Converts frequency in Hz to nearest MIDI note number, name, and cents offset. */
export function frequencyToNoteInfo(freq: number): {
  midi: number;
  noteName: string;
  octave: number;
  label: string;
  cents: number;
} {
  const clamped = clampFrequency(freq);
  const midiFloat = 69 + 12 * Math.log2(clamped / 440);
  const midi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - midi) * 100);
  const noteName = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return {
    midi,
    noteName,
    octave,
    label: `${noteName}${octave}`,
    cents,
  };
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Returns the audible spectrum band containing a given frequency. */
export function getSpectrumBand(freq: number): SpectrumBand {
  const clamped = clampFrequency(freq);
  return (
    SPECTRUM_BANDS.find((band) => clamped >= band.minHz && clamped < band.maxHz) ??
    SPECTRUM_BANDS[SPECTRUM_BANDS.length - 1]
  );
}

/** Smoothly maps a frequency across the full audible spectrum to a vivid neon HSL/hex color. */
export function frequencyToNeonHex(freq: number): string {
  const t = frequencyToLogNorm(freq);
  // 0.0 -> 338° (magenta-red sub bass)
  // 0.25 -> 18° (neon coral/orange bass)
  // 0.42 -> 52° (electric amber low-mid)
  // 0.58 -> 152° (neon emerald mid)
  // 0.72 -> 192° (cyan upper-mid)
  // 0.86 -> 232° (electric cobalt presence)
  // 1.0 -> 288° (ultraviolet brilliance)
  const hueStops: Array<[number, number]> = [
    [0.0, 338],
    [0.2, 14],
    [0.36, 48],
    [0.52, 148],
    [0.68, 190],
    [0.84, 228],
    [1.0, 286],
  ];

  let hue = 190;
  for (let i = 0; i < hueStops.length - 1; i++) {
    const [t0, h0] = hueStops[i];
    const [t1, h1] = hueStops[i + 1];
    if (t >= t0 && t <= t1) {
      const local = (t - t0) / (t1 - t0);
      let dh = h1 - h0;
      if (dh > 180) dh -= 360;
      if (dh < -180) dh += 360;
      hue = (h0 + dh * local + 360) % 360;
      break;
    }
  }

  return hslToHex(hue, 100, 58);
}

export function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function formatFrequency(freq: number): string {
  if (freq >= 1000) {
    return `${(freq / 1000).toFixed(freq >= 10000 ? 1 : 2)} kHz`;
  }
  return `${freq.toFixed(freq < 100 ? 1 : 0)} Hz`;
}

/** Suggests a physically evocative string length ratio based on frequency (low = long, high = short). */
export function suggestedLengthForFrequency(freq: number): number {
  const norm = frequencyToLogNorm(freq);
  const ratio = 1.0 - norm * 0.62;
  return Number(Math.min(1.0, Math.max(0.28, ratio)).toFixed(2));
}

/** Suggests visual thickness (low = thick bass string, high = thin treble string). */
export function suggestedThicknessForFrequency(freq: number): number {
  const norm = frequencyToLogNorm(freq);
  const thickness = 5.6 - norm * 4.0;
  return Number(Math.min(8, Math.max(1.4, thickness)).toFixed(1));
}

const SCALE_INTERVALS: Record<string, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  pentatonic: [0, 3, 5, 7, 10],
  // Hirajoshi: C, D, Eb, G, Ab (0, 2, 3, 7, 8)
  hirajoshi: [0, 2, 3, 7, 8],
};

export type ScaleMode =
  | 'free'
  | 'chromatic'
  | 'pentatonic'
  | 'hirajoshi'
  | 'major'
  | 'minor'
  | 'harmonicMinor'
  | 'dorian'
  | 'lydian'
  | 'harmonic';

/** Precomputes a fixed table of frequencies (default 24 notes) in the chosen scale. */
export function buildScaleTable(
  mode: ScaleMode,
  rootMidi = 36, // C2
  count = 24,
): number[] {
  if (mode === 'harmonic') {
    const fundamental = midiToFrequency(rootMidi);
    return Array.from({ length: count }, (_, i) => clampFrequency(fundamental * (i + 1)));
  }
  const intervals =
    mode === 'free' ? SCALE_INTERVALS.hirajoshi : (SCALE_INTERVALS[mode] ?? SCALE_INTERVALS.chromatic);
  const table: number[] = [];
  for (let i = 0; i < count; i++) {
    const octave = Math.floor(i / intervals.length);
    const step = intervals[i % intervals.length];
    table.push(clampFrequency(midiToFrequency(rootMidi + octave * 12 + step)));
  }
  return table;
}

/** Snaps a frequency to the selected tuning mode (free, scale, or harmonic series of 55Hz). */
export function snapFrequencyToScale(freq: number, mode: ScaleMode): number {
  const clamped = clampFrequency(freq);
  if (mode === 'free') return clamped;
  if (mode === 'harmonic') {
    const fundamental = 55; // A1
    const n = Math.max(1, Math.round(clamped / fundamental));
    return clampFrequency(n * fundamental);
  }
  const intervals = SCALE_INTERVALS[mode] ?? SCALE_INTERVALS.chromatic;
  const midiFloat = 69 + 12 * Math.log2(clamped / 440);
  const octave = Math.floor(midiFloat / 12);
  let bestMidi = Math.round(midiFloat);
  let bestDist = Infinity;

  for (let o = octave - 1; o <= octave + 1; o++) {
    for (const iv of intervals) {
      const candidate = o * 12 + iv;
      const dist = Math.abs(candidate - midiFloat);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = candidate;
      }
    }
  }
  return clampFrequency(midiToFrequency(bestMidi));
}
