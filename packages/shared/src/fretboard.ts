export type FretboardInstrumentId =
  | 'acoustic-steel'
  | 'classical'
  | 'single-coil'
  | 'humbucker'
  | 'bass';

export interface OpenStringSpec {
  label: string;
  frequency: number;
  thickness: number;
  color: string;
}

export interface FretboardInstrumentSpec {
  id: FretboardInstrumentId;
  label: string;
  shortLabel: string;
  description: string;
  accent: string;
  bodyColor: string;
  woodColor: string;
  /** Standard tuning strings ordered low-to-high */
  strings: OpenStringSpec[];
  /** Default synthesis timbre profile */
  drive: number;
  lowpassCutoff: number;
  damping: number;
  harmonics: number;
  decay: number;
}

export const GUITAR_STANDARD_STRINGS: OpenStringSpec[] = [
  { label: 'E2', frequency: 82.41, thickness: 4.8, color: '#ff3b6b' },
  { label: 'A2', frequency: 110.0, thickness: 4.0, color: '#ff8a00' },
  { label: 'D3', frequency: 146.83, thickness: 3.3, color: '#ffbe0b' },
  { label: 'G3', frequency: 196.0, thickness: 2.7, color: '#00f59b' },
  { label: 'B3', frequency: 246.94, thickness: 2.1, color: '#00e5ff' },
  { label: 'E4', frequency: 329.63, thickness: 1.6, color: '#b84dff' },
];

export const BASS_STANDARD_STRINGS: OpenStringSpec[] = [
  { label: 'E1', frequency: 41.2, thickness: 6.2, color: '#ff1f6d' },
  { label: 'A1', frequency: 55.0, thickness: 5.2, color: '#ff6b00' },
  { label: 'D2', frequency: 73.42, thickness: 4.3, color: '#ffbe0b' },
  { label: 'G2', frequency: 98.0, thickness: 3.5, color: '#00f59b' },
];

export const FRETBOARD_INSTRUMENTS: FretboardInstrumentSpec[] = [
  {
    id: 'acoustic-steel',
    label: 'Violão Aço',
    shortLabel: 'Aço',
    description: 'Brilho cristalino de cordas de aço para pop e folk',
    accent: '#e9c46a',
    bodyColor: '#5f3f26',
    woodColor: '#3d2516',
    strings: GUITAR_STANDARD_STRINGS,
    drive: 0.04,
    lowpassCutoff: 15000,
    damping: 0.22,
    harmonics: 0.82,
    decay: 3.8,
  },
  {
    id: 'classical',
    label: 'Violão Clássico',
    shortLabel: 'Clássico',
    description: 'Som quente e arredondado de cordas de nylon',
    accent: '#f4a261',
    bodyColor: '#7a4b2a',
    woodColor: '#2e1d14',
    strings: GUITAR_STANDARD_STRINGS,
    drive: 0.0,
    lowpassCutoff: 6800,
    damping: 0.48,
    harmonics: 0.48,
    decay: 3.4,
  },
  {
    id: 'single-coil',
    label: 'Guitarra Single-coil',
    shortLabel: 'Single',
    description: 'Estalado e definido estilo Stratocaster',
    accent: '#00e5ff',
    bodyColor: '#1f5a73',
    woodColor: '#452818',
    strings: GUITAR_STANDARD_STRINGS,
    drive: 0.22,
    lowpassCutoff: 12500,
    damping: 0.16,
    harmonics: 0.88,
    decay: 3.5,
  },
  {
    id: 'humbucker',
    label: 'Guitarra Humbucker',
    shortLabel: 'Humbucker',
    description: 'Encorpado e quente para rock e solos',
    accent: '#ff4d6d',
    bodyColor: '#692128',
    woodColor: '#2a1814',
    strings: GUITAR_STANDARD_STRINGS,
    drive: 0.48,
    lowpassCutoff: 8800,
    damping: 0.2,
    harmonics: 0.9,
    decay: 4.0,
  },
  {
    id: 'bass',
    label: 'Baixo 4 Cordas',
    shortLabel: 'Baixo',
    description: 'Graves profundos e encorpados (E1–G2)',
    accent: '#00f59b',
    bodyColor: '#1e2c3a',
    woodColor: '#2c1f18',
    strings: BASS_STANDARD_STRINGS,
    drive: 0.16,
    lowpassCutoff: 2800,
    damping: 0.4,
    harmonics: 0.56,
    decay: 4.2,
  },
];

export interface ChordShape {
  name: string;
  label: string;
  /** Fret index per string low-to-high; -1 = muted */
  frets: number[];
}

export const OPEN_CHORDS: ChordShape[] = [
  { name: 'C', label: 'Dó Maior', frets: [-1, 3, 2, 0, 1, 0] },
  { name: 'D', label: 'Ré Maior', frets: [-1, -1, 0, 2, 3, 2] },
  { name: 'Dm', label: 'Ré Menor', frets: [-1, -1, 0, 2, 3, 1] },
  { name: 'E', label: 'Mi Maior', frets: [0, 2, 2, 1, 0, 0] },
  { name: 'Em', label: 'Mi Menor', frets: [0, 2, 2, 0, 0, 0] },
  { name: 'F', label: 'Fá Maior', frets: [1, 3, 3, 2, 1, 1] },
  { name: 'G', label: 'Sol Maior', frets: [3, 2, 0, 0, 0, 3] },
  { name: 'A', label: 'Lá Maior', frets: [-1, 0, 2, 2, 2, 0] },
  { name: 'Am', label: 'Lá Menor', frets: [-1, 0, 2, 2, 1, 0] },
  { name: 'Bm', label: 'Si Menor', frets: [-1, 2, 4, 4, 3, 2] },
];

export const BASS_CHORD_ROOTS: Record<string, number[]> = {
  C: [-1, 3, -1, -1],
  D: [-1, 5, -1, -1],
  Dm: [-1, 5, -1, -1],
  E: [0, -1, -1, -1],
  Em: [0, -1, -1, -1],
  F: [1, -1, -1, -1],
  G: [3, -1, -1, -1],
  A: [-1, 0, -1, -1],
  Am: [-1, 0, -1, -1],
  Bm: [-1, 2, -1, -1],
};

/** Exact equal-temperament frequency for a given open string and fret number. */
export function fretFrequency(openHz: number, fret: number): number {
  return openHz * Math.pow(2, Math.max(0, fret) / 12);
}
