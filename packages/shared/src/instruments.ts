export type InstrumentMode = 'strings' | 'piano' | 'synth' | 'guitar' | 'drums';

export type SynthStyle = 'bright' | 'warm' | 'fm-bell' | 'sub-bass' | 'karplus';

export interface InstrumentOption {
  id: InstrumentMode;
  label: string;
  description: string;
  color: string;
}

export const INSTRUMENT_OPTIONS: InstrumentOption[] = [
  { id: 'strings', label: 'Cordas', description: 'Cordas neon Karplus-Strong', color: '#00e5ff' },
  { id: 'piano', label: 'Piano', description: 'Timbre acústico percussivo', color: '#ffbe0b' },
  { id: 'synth', label: 'Synth', description: 'Sintetizador multi-estilo', color: '#b84dff' },
  { id: 'guitar', label: 'Guitarra', description: 'Corda elétrica brilhante', color: '#ff2b6b' },
  { id: 'drums', label: 'Bateria', description: 'Kit virtual + baquetas AR', color: '#00f59b' },
];

export interface SynthStyleOption {
  id: SynthStyle;
  label: string;
  color: string;
}

export const SYNTH_STYLE_OPTIONS: SynthStyleOption[] = [
  { id: 'bright', label: 'Bright Synth', color: '#ffbe0b' },
  { id: 'warm', label: 'Warm Pad', color: '#00e5ff' },
  { id: 'fm-bell', label: 'FM Bell', color: '#c84bff' },
  { id: 'sub-bass', label: 'Sub Bass', color: '#ff2b6b' },
  { id: 'karplus', label: 'Karplus String', color: '#00f59b' },
];

export type DrumPadId = 'kick' | 'snare' | 'hihat-closed' | 'hihat-open' | 'tom' | 'crash';

export interface DrumPadConfig {
  id: DrumPadId;
  label: string;
  shortLabel: string;
  color: string;
  /** Normalized position in AR viewport (mirrored space 0..1) */
  x: number;
  y: number;
  radius: number;
}

export const DRUM_PADS: DrumPadConfig[] = [
  { id: 'crash', label: 'Crash', shortLabel: 'CRASH', color: '#ffbe0b', x: 0.22, y: 0.28, radius: 0.082 },
  { id: 'hihat-open', label: 'Hi-Hat Open', shortLabel: 'HH-O', color: '#00e5ff', x: 0.78, y: 0.28, radius: 0.078 },
  { id: 'tom', label: 'Tom', shortLabel: 'TOM', color: '#b84dff', x: 0.5, y: 0.34, radius: 0.082 },
  { id: 'snare', label: 'Snare', shortLabel: 'SNARE', color: '#ff2b6b', x: 0.3, y: 0.6, radius: 0.088 },
  { id: 'hihat-closed', label: 'Hi-Hat', shortLabel: 'HH', color: '#4d7cff', x: 0.72, y: 0.58, radius: 0.078 },
  { id: 'kick', label: 'Kick', shortLabel: 'KICK', color: '#00f59b', x: 0.5, y: 0.74, radius: 0.095 },
];
