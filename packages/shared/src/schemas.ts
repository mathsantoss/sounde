import { z } from 'zod';

export const MIN_FREQUENCY = 20;
export const MAX_FREQUENCY = 20000;

export const WaveformTypeSchema = z.enum([
  'karplus',
  'sine',
  'triangle',
  'sawtooth',
  'square',
  'harmonic',
]);
export type WaveformType = z.infer<typeof WaveformTypeSchema>;

export const ColorModeSchema = z.enum(['spectrum', 'custom']);
export type ColorMode = z.infer<typeof ColorModeSchema>;

export const StringConfigSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(40),
  frequency: z.number().min(MIN_FREQUENCY).max(MAX_FREQUENCY),
  /** Relative visual length of the string (0.25 to 1.0 of stage width) */
  lengthRatio: z.number().min(0.25).max(1.0),
  /** Visual thickness in logical CSS pixels */
  thickness: z.number().min(1).max(10),
  waveform: WaveformTypeSchema,
  colorMode: ColorModeSchema,
  /** Custom neon hex color used when colorMode === 'custom' */
  customColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Glow intensity multiplier (0.2 to 2.5) */
  glowIntensity: z.number().min(0.2).max(2.5),
  /** Gain (0 to 1) */
  volume: z.number().min(0).max(1),
  /** Stereo pan (-1 left to +1 right) */
  pan: z.number().min(-1).max(1),
  /** Decay duration in seconds */
  decay: z.number().min(0.2).max(10),
  /** High-frequency damping (0 bright to 0.95 warm/muted) */
  damping: z.number().min(0).max(0.95),
  /** Harmonic richness / overtone blend (0 to 1) */
  harmonics: z.number().min(0).max(1),
  /** Continuous drone/sustain mode */
  sustain: z.boolean(),
  muted: z.boolean(),
  solo: z.boolean(),
});
export type StringConfig = z.infer<typeof StringConfigSchema>;

export const MasterSettingsSchema = z.object({
  volume: z.number().min(0).max(1),
  reverbMix: z.number().min(0).max(1),
  delayMix: z.number().min(0).max(1),
  delayTime: z.number().min(0.05).max(1.0),
  delayFeedback: z.number().min(0).max(0.85).default(0.38),
  lowpassCutoff: z.number().min(200).max(20000),
  drive: z.number().min(0).max(1).default(0.08),
  outputBoost: z.number().min(0.5).max(3.0).default(2.15),
  eqLowDb: z.number().min(-12).max(12).default(0),
  eqMidDb: z.number().min(-12).max(12).default(0),
  eqHighDb: z.number().min(-12).max(12).default(0),
  stereoWidth: z.number().min(0).max(2).default(1.0),
  referencePitch: z.number().min(415).max(466).default(440),
  autoPlaySpeed: z.number().min(0.5).max(2.0).default(1.0),
  /** Links visual string length & thickness to pitch using Mersenne's law */
  physicsCoupling: z.boolean().default(false),
  /** 'balanced' (low CPU, cached) vs 'ultra' (6 partials, longer reverb/Karplus, 2x oversample) */
  audioQuality: z.enum(['balanced', 'ultra']).default('balanced'),
  showSpectrum: z.boolean(),
  showWaveform: z.boolean(),
  showNodes: z.boolean(),
  showLabels: z.boolean(),
  strumEnabled: z.boolean(),
  snapScale: z.enum([
    'free',
    'chromatic',
    'pentatonic',
    'hirajoshi',
    'major',
    'minor',
    'harmonicMinor',
    'dorian',
    'lydian',
    'harmonic',
  ]),
});
export type MasterSettings = z.infer<typeof MasterSettingsSchema>;

export const StudioSceneSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  description: z.string().max(240).default(''),
  category: z.enum(['acoustic', 'ambient', 'synth', 'spectrum', 'custom']).default('custom'),
  strings: z.array(StringConfigSchema).min(1).max(24),
  master: MasterSettingsSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  builtIn: z.boolean().default(false),
});
export type StudioScene = z.infer<typeof StudioSceneSchema>;

export const CreateScenePayloadSchema = StudioSceneSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  builtIn: true,
});
export type CreateScenePayload = z.infer<typeof CreateScenePayloadSchema>;

export const UpdateScenePayloadSchema = CreateScenePayloadSchema.partial();
export type UpdateScenePayload = z.infer<typeof UpdateScenePayloadSchema>;

export interface SpectrumBand {
  id: string;
  label: string;
  minHz: number;
  maxHz: number;
  color: string;
  description: string;
}

export const SPECTRUM_BANDS: SpectrumBand[] = [
  { id: 'sub-bass', label: 'Sub-Bass', minHz: 20, maxHz: 60, color: '#ff1f6d', description: 'Ressonância física profunda' },
  { id: 'bass', label: 'Bass', minHz: 60, maxHz: 250, color: '#ff4e2b', description: 'Fundação e corpo harmônico' },
  { id: 'low-mid', label: 'Low-Mid', minHz: 250, maxHz: 500, color: '#ffbe0b', description: 'Calor e presença grave' },
  { id: 'mid', label: 'Mid', minHz: 500, maxHz: 2000, color: '#00f59b', description: 'Definição melódica central' },
  { id: 'upper-mid', label: 'Upper-Mid', minHz: 2000, maxHz: 4000, color: '#00e5ff', description: 'Ataque e articulação' },
  { id: 'presence', label: 'Presence', minHz: 4000, maxHz: 6000, color: '#4d7cff', description: 'Clareza e foco espacial' },
  { id: 'brilliance', label: 'Brilliance', minHz: 6000, maxHz: 20000, color: '#c84bff', description: 'Ar, cintilância e harmônicos' },
];

export const DEFAULT_MASTER_SETTINGS: MasterSettings = {
  volume: 0.72,
  reverbMix: 0.34,
  delayMix: 0.16,
  delayTime: 0.28,
  delayFeedback: 0.38,
  lowpassCutoff: 16500,
  drive: 0.08,
  outputBoost: 2.15,
  eqLowDb: 0,
  eqMidDb: 0,
  eqHighDb: 0,
  stereoWidth: 1.0,
  referencePitch: 440,
  autoPlaySpeed: 1.0,
  physicsCoupling: false,
  audioQuality: 'balanced',
  showSpectrum: true,
  showWaveform: true,
  showNodes: true,
  showLabels: true,
  strumEnabled: true,
  snapScale: 'free',
};
