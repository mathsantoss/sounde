export type PrismThemeId = 'cosmic' | 'crimson' | 'midnight' | 'forest' | 'mono' | 'gold';

export interface PrismTheme {
  id: PrismThemeId;
  label: string;
  swatch: string;
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  gridColor: string;
  labelColor: string;
  starColor: string;
  voiceColors: readonly string[];
}

export const PRISM_THEMES: Record<PrismThemeId, PrismTheme> = {
  cosmic: {
    id: 'cosmic',
    label: 'Cosmic',
    swatch: '#b84dff',
    bgTop: '#070a14',
    bgMid: '#1f1636',
    bgBottom: '#161029',
    gridColor: 'rgba(226, 232, 240, 0.16)',
    labelColor: '#f8fafc',
    starColor: 'rgba(255, 255, 255, 0.72)',
    voiceColors: ['#67e8f9', '#86efac', '#fde68a', '#fda4af', '#f0abfc', '#c084fc', '#93c5fd', '#7dd3fc'],
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    swatch: '#e11d48',
    bgTop: '#2a0912',
    bgMid: '#4c111e',
    bgBottom: '#2d0a13',
    gridColor: 'rgba(255, 228, 230, 0.18)',
    labelColor: '#fff1f2',
    starColor: 'rgba(255, 210, 220, 0.5)',
    voiceColors: ['#fde047', '#fb7185', '#f472b6', '#93c5fd', '#f8fafc', '#fda4af', '#fcd34d'],
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight',
    swatch: '#3b82f6',
    bgTop: '#050816',
    bgMid: '#0d1b3e',
    bgBottom: '#070f26',
    gridColor: 'rgba(186, 230, 253, 0.16)',
    labelColor: '#e0f2fe',
    starColor: 'rgba(186, 230, 253, 0.65)',
    voiceColors: ['#38bdf8', '#818cf8', '#a78bfa', '#2dd4bf', '#f8fafc', '#60a5fa', '#67e8f9'],
  },
  forest: {
    id: 'forest',
    label: 'Forest',
    swatch: '#10b981',
    bgTop: '#04140e',
    bgMid: '#0a2a20',
    bgBottom: '#051a14',
    gridColor: 'rgba(167, 243, 208, 0.16)',
    labelColor: '#ecfdf5',
    starColor: 'rgba(167, 243, 208, 0.52)',
    voiceColors: ['#34d399', '#a3e635', '#2dd4bf', '#fde047', '#f0fdf4', '#6ee7b7', '#5eead4'],
  },
  mono: {
    id: 'mono',
    label: 'Mono',
    swatch: '#94a3b8',
    bgTop: '#09090b',
    bgMid: '#18181b',
    bgBottom: '#0a0a0c',
    gridColor: 'rgba(255, 255, 255, 0.14)',
    labelColor: '#fafafa',
    starColor: 'rgba(255, 255, 255, 0.4)',
    voiceColors: ['#f8fafc', '#cbd5e1', '#94a3b8', '#e2e8f0', '#64748b', '#f1f5f9', '#cbd5e1'],
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    swatch: '#f59e0b',
    bgTop: '#160f05',
    bgMid: '#2e1f09',
    bgBottom: '#1a1206',
    gridColor: 'rgba(253, 230, 138, 0.16)',
    labelColor: '#fef3c7',
    starColor: 'rgba(253, 224, 71, 0.55)',
    voiceColors: ['#fbbf24', '#fde047', '#fb923c', '#f8fafc', '#fcd34d', '#f59e0b', '#fef08a'],
  },
};

export const CHORD_ROOT_OPTIONS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export const CHORD_QUALITY_OPTIONS: Array<{ id: string; label: string }> = [
  { id: '', label: 'Maj' },
  { id: 'm', label: 'm' },
  { id: '7', label: '7' },
  { id: 'm7', label: 'm7' },
  { id: 'maj7', label: 'maj7' },
  { id: 'm9', label: 'm9' },
  { id: 'maj9', label: 'maj9' },
  { id: 'add9', label: 'add9' },
  { id: 'sus2', label: 'sus2' },
  { id: 'sus4', label: 'sus4' },
  { id: 'dim', label: 'dim' },
  { id: 'aug', label: 'aug' },
];

export interface PrismChordPreset {
  id: string;
  label: string;
  progression: string;
  bpm: number;
  beatsPerChord: number;
  theme: PrismThemeId;
  soundId?: 'grand-piano' | 'studio-pad' | 'gothic-organ' | 'full-orchestra' | 'rhodes' | 'glass-chime';
}

export const PRISM_PRESETS: PrismChordPreset[] = [
  {
    id: 'dune',
    label: 'Dune',
    progression: 'Dm Eb Dm C Bb Am Dm',
    bpm: 64,
    beatsPerChord: 4,
    theme: 'gold',
    soundId: 'full-orchestra',
  },
  {
    id: 'interstellar',
    label: 'Interstellar',
    progression: 'Am9 Fmaj7 Cmaj9 G6',
    bpm: 76,
    beatsPerChord: 4,
    theme: 'cosmic',
    soundId: 'gothic-organ',
  },
  {
    id: 'blade-runner',
    label: 'Blade Runner',
    progression: 'Cmaj7 Fmaj7 Abmaj7 Gsus4',
    bpm: 68,
    beatsPerChord: 4,
    theme: 'midnight',
    soundId: 'studio-pad',
  },
  {
    id: 'bloom',
    label: 'Bloom',
    progression: 'Bbm9 Bbm(add9) C Dbmaj9 Fm7 Eb',
    bpm: 78,
    beatsPerChord: 4,
    theme: 'cosmic',
    soundId: 'grand-piano',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    progression: 'G B C Cm',
    bpm: 90,
    beatsPerChord: 4,
    theme: 'crimson',
    soundId: 'full-orchestra',
  },
  {
    id: 'pop',
    label: 'Pop',
    progression: 'C G Am F',
    bpm: 108,
    beatsPerChord: 4,
    theme: 'midnight',
    soundId: 'rhodes',
  },
  {
    id: 'anthem',
    label: 'Anthem',
    progression: 'Am F C G',
    bpm: 96,
    beatsPerChord: 4,
    theme: 'forest',
    soundId: 'studio-pad',
  },
  {
    id: 'runaway',
    label: 'Runaway',
    progression: 'E D#m C#m A',
    bpm: 85,
    beatsPerChord: 4,
    theme: 'gold',
    soundId: 'grand-piano',
  },
];

export interface ParsedChord {
  raw: string;
  symbol: string;
  root: string;
  accidental: string;
  suffix: string;
  bassLabel: string | null;
  midis: number[];
  frequencies: number[];
  noteNames: string[];
  roman: string;
}

const ROOT_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function midiToFrequency(midi: number): number {
  return Number((440 * Math.pow(2, (midi - 69) / 12)).toFixed(2));
}

export function midiToNoteName(midi: number, withOctave = true): string {
  const name = NOTE_NAMES_FLAT[((midi % 12) + 12) % 12];
  if (!withOctave) return name;
  const oct = Math.floor(midi / 12) - 1;
  return `${name}${oct}`;
}

function resolveIntervals(suffixRaw: string): number[] {
  const s = suffixRaw.replace(/\s+/g, '').replace(/[()]/g, '');
  const lower = s.toLowerCase();

  if (lower === 'm9' || lower === 'min9' || lower === '-9') return [0, 3, 7, 10, 14];
  if (lower === 'maj9' || s === 'M9' || lower === '△9') return [0, 4, 7, 11, 14];
  if (lower === 'madd9' || lower === 'minadd9') return [0, 3, 7, 14];
  if (lower === 'add9') return [0, 4, 7, 14];
  if (lower === '9') return [0, 4, 7, 10, 14];
  if (lower === 'm11' || lower === 'min11') return [0, 3, 7, 10, 14, 17];
  if (lower === '11') return [0, 4, 7, 10, 14, 17];
  if (lower === '13') return [0, 4, 7, 10, 14, 21];
  if (lower === 'maj7' || s === 'M7' || lower === '△7' || lower === '△') return [0, 4, 7, 11];
  if (lower === 'm7b5' || lower === 'ø' || lower === 'ø7') return [0, 3, 6, 10];
  if (lower === 'dim7' || lower === '°7') return [0, 3, 6, 9];
  if (lower === 'dim' || lower === '°') return [0, 3, 6];
  if (lower === 'aug' || lower === '+') return [0, 4, 8];
  if (lower === 'm7' || lower === 'min7' || lower === '-7') return [0, 3, 7, 10];
  if (lower === 'm6' || lower === 'min6') return [0, 3, 7, 9];
  if (lower === '6') return [0, 4, 7, 9];
  if (lower === '7') return [0, 4, 7, 10];
  if (lower === 'sus2') return [0, 2, 7];
  if (lower === 'sus4' || lower === 'sus') return [0, 5, 7];
  if (lower === '5') return [0, 7];
  if (lower === 'm' || lower === 'min' || lower === '-') return [0, 3, 7];
  return [0, 4, 7];
}

function romanForRoot(rootMidiClass: number, keyRootClass: number, isMinor: boolean): string {
  const diff = (rootMidiClass - keyRootClass + 12) % 12;
  const map: Record<number, string> = {
    0: 'I',
    1: 'bII',
    2: 'II',
    3: 'bIII',
    4: 'III',
    5: 'IV',
    6: '#IV',
    7: 'V',
    8: 'bVI',
    9: 'VI',
    10: 'bVII',
    11: 'VII',
  };
  const base = map[diff] ?? 'I';
  return isMinor ? base.toLowerCase() : base;
}

export function parseChordSymbol(token: string, keyRootClass = 0): ParsedChord | null {
  const cleaned = token.trim();
  if (!cleaned) return null;

  const match = cleaned.match(/^([A-Ga-g])([#b♯♭]?)(.*?)(?:\/([A-Ga-g][#b♯♭]?))?$/);
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const rawAcc = match[2].replace('♯', '#').replace('♭', 'b');
  const suffixRaw = match[3] ?? '';
  const slashRaw = match[4]?.replace('♯', '#').replace('♭', 'b');

  const rootKey = `${letter}${rawAcc}`;
  const rootClass = ROOT_SEMITONES[rootKey];
  if (rootClass === undefined) return null;

  const intervals = resolveIntervals(suffixRaw);
  const bassMidi =
    slashRaw && ROOT_SEMITONES[slashRaw[0].toUpperCase() + slashRaw.slice(1)] !== undefined
      ? 48 + ROOT_SEMITONES[slashRaw[0].toUpperCase() + slashRaw.slice(1)]
      : 48 + rootClass;

  const upperMidis = intervals.map((iv) => 60 + rootClass + iv);
  const midis = [bassMidi, ...upperMidis.filter((m, idx) => idx > 0 || m !== bassMidi)];
  const uniqueMidis = Array.from(new Set(midis)).sort((a, b) => a - b);

  const isMinor = /^(m|min|-|dim|°)/i.test(suffixRaw) && !/^maj/i.test(suffixRaw);
  const roman = romanForRoot(rootClass, keyRootClass, isMinor) + suffixRaw.replace(/^m(?!aj)/, '').replace(/[()]/g, '');

  return {
    raw: cleaned,
    symbol: cleaned,
    root: letter,
    accidental: rawAcc === 'b' ? '♭' : rawAcc === '#' ? '♯' : '',
    suffix: suffixRaw,
    bassLabel: slashRaw ?? null,
    midis: uniqueMidis,
    frequencies: uniqueMidis.map(midiToFrequency),
    noteNames: uniqueMidis.map((m) => midiToNoteName(m, false)),
    roman,
  };
}

export function parseChordProgression(input: string): ParsedChord[] {
  const tokens = input
    .split(/[\s,|→>-]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return [];

  const first = parseChordSymbol(tokens[0], 0);
  const keyClass = first ? first.midis[0] % 12 : 0;

  const chords: ParsedChord[] = [];
  for (const tok of tokens) {
    const parsed = parseChordSymbol(tok, keyClass);
    if (parsed) chords.push(parsed);
  }
  return chords;
}
