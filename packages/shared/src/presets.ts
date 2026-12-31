import { DEFAULT_MASTER_SETTINGS, type StudioScene } from './schemas.js';
import { frequencyToNeonHex } from './spectrum.js';

const NOW = '2026-12-30T00:00:00.000Z';

export const BUILT_IN_SCENES: StudioScene[] = [
  {
    id: 'full-spectrum-harp',
    name: 'Full Spectrum Harp',
    description: '8 cordas neon cobrindo de 32 Hz (Sub-Bass) até 12 kHz (Brilliance) com comprimentos graduais.',
    category: 'spectrum',
    builtIn: true,
    createdAt: NOW,
    updatedAt: NOW,
    master: { ...DEFAULT_MASTER_SETTINGS },
    strings: [
      { id: 's-1', label: 'Sub C1', frequency: 32.7, lengthRatio: 1.0, thickness: 5.8, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(32.7), glowIntensity: 1.4, volume: 0.72, pan: -0.35, decay: 4.8, damping: 0.35, harmonics: 0.45, sustain: false, muted: false, solo: false },
      { id: 's-2', label: 'Bass A2', frequency: 110.0, lengthRatio: 0.92, thickness: 4.6, waveform: 'karplus', colorMode: 'spectrum', customColor: frequencyToNeonHex(110), glowIntensity: 1.35, volume: 0.78, pan: -0.22, decay: 3.6, damping: 0.4, harmonics: 0.65, sustain: false, muted: false, solo: false },
      { id: 's-3', label: 'Low E3', frequency: 164.8, lengthRatio: 0.84, thickness: 3.9, waveform: 'karplus', colorMode: 'spectrum', customColor: frequencyToNeonHex(164.8), glowIntensity: 1.3, volume: 0.75, pan: -0.1, decay: 3.2, damping: 0.32, harmonics: 0.7, sustain: false, muted: false, solo: false },
      { id: 's-4', label: 'Warm C4', frequency: 261.6, lengthRatio: 0.76, thickness: 3.2, waveform: 'triangle', colorMode: 'spectrum', customColor: frequencyToNeonHex(261.6), glowIntensity: 1.25, volume: 0.72, pan: 0.0, decay: 2.8, damping: 0.28, harmonics: 0.62, sustain: false, muted: false, solo: false },
      { id: 's-5', label: 'Mid A4', frequency: 440.0, lengthRatio: 0.68, thickness: 2.7, waveform: 'harmonic', colorMode: 'spectrum', customColor: frequencyToNeonHex(440), glowIntensity: 1.3, volume: 0.68, pan: 0.12, decay: 2.6, damping: 0.25, harmonics: 0.8, sustain: false, muted: false, solo: false },
      { id: 's-6', label: 'Upper E5', frequency: 659.3, lengthRatio: 0.58, thickness: 2.2, waveform: 'karplus', colorMode: 'spectrum', customColor: frequencyToNeonHex(659.3), glowIntensity: 1.25, volume: 0.62, pan: 0.24, decay: 2.3, damping: 0.22, harmonics: 0.74, sustain: false, muted: false, solo: false },
      { id: 's-7', label: 'Air C7', frequency: 2093.0, lengthRatio: 0.46, thickness: 1.7, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(2093), glowIntensity: 1.2, volume: 0.45, pan: 0.36, decay: 1.9, damping: 0.18, harmonics: 0.55, sustain: false, muted: false, solo: false },
      { id: 's-8', label: 'Shimmer 10k', frequency: 10000, lengthRatio: 0.34, thickness: 1.4, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(10000), glowIntensity: 1.4, volume: 0.22, pan: 0.48, decay: 1.4, damping: 0.12, harmonics: 0.3, sustain: false, muted: false, solo: false },
    ],
  },
  {
    id: 'cyber-guitar-drop-d',
    name: 'Cyber Guitar (Drop D)',
    description: 'Afinação Drop D em estilo sintetizador Karplus-Strong com cordas espessas e brilho elétrico.',
    category: 'acoustic',
    builtIn: true,
    createdAt: NOW,
    updatedAt: NOW,
    master: { ...DEFAULT_MASTER_SETTINGS, reverbMix: 0.24, delayMix: 0.22, delayTime: 0.22 },
    strings: [
      { id: 'g-1', label: 'D2', frequency: 73.42, lengthRatio: 0.98, thickness: 5.2, waveform: 'karplus', colorMode: 'custom', customColor: '#ff2b6b', glowIntensity: 1.45, volume: 0.82, pan: -0.4, decay: 3.8, damping: 0.36, harmonics: 0.82, sustain: false, muted: false, solo: false },
      { id: 'g-2', label: 'A2', frequency: 110.0, lengthRatio: 0.92, thickness: 4.4, waveform: 'karplus', colorMode: 'custom', customColor: '#ff7b00', glowIntensity: 1.3, volume: 0.78, pan: -0.25, decay: 3.4, damping: 0.34, harmonics: 0.78, sustain: false, muted: false, solo: false },
      { id: 'g-3', label: 'D3', frequency: 146.83, lengthRatio: 0.86, thickness: 3.7, waveform: 'karplus', colorMode: 'custom', customColor: '#ffea00', glowIntensity: 1.25, volume: 0.75, pan: -0.08, decay: 3.1, damping: 0.3, harmonics: 0.75, sustain: false, muted: false, solo: false },
      { id: 'g-4', label: 'G3', frequency: 196.0, lengthRatio: 0.8, thickness: 3.0, waveform: 'karplus', colorMode: 'custom', customColor: '#00f59b', glowIntensity: 1.25, volume: 0.72, pan: 0.1, decay: 2.8, damping: 0.26, harmonics: 0.72, sustain: false, muted: false, solo: false },
      { id: 'g-5', label: 'B3', frequency: 246.94, lengthRatio: 0.74, thickness: 2.4, waveform: 'karplus', colorMode: 'custom', customColor: '#00e5ff', glowIntensity: 1.3, volume: 0.68, pan: 0.26, decay: 2.5, damping: 0.22, harmonics: 0.7, sustain: false, muted: false, solo: false },
      { id: 'g-6', label: 'E4', frequency: 329.63, lengthRatio: 0.68, thickness: 1.9, waveform: 'karplus', colorMode: 'custom', customColor: '#b84dff', glowIntensity: 1.4, volume: 0.64, pan: 0.42, decay: 2.2, damping: 0.18, harmonics: 0.68, sustain: false, muted: false, solo: false },
    ],
  },
  {
    id: 'harmonic-series-lab',
    name: 'Harmonic Series Lab',
    description: 'Série harmônica pura baseada em 55 Hz (A1) para estudo visual de nós e sobretons.',
    category: 'synth',
    builtIn: true,
    createdAt: NOW,
    updatedAt: NOW,
    master: { ...DEFAULT_MASTER_SETTINGS, reverbMix: 0.48, snapScale: 'harmonic', showNodes: true },
    strings: Array.from({ length: 8 }, (_, idx) => {
      const n = idx + 1;
      const freq = 55 * n;
      return {
        id: `h-${n}`,
        label: `H${n} · ${freq}Hz`,
        frequency: freq,
        lengthRatio: Number((1.0 - idx * 0.08).toFixed(2)),
        thickness: Number((4.8 - idx * 0.4).toFixed(1)),
        waveform: 'harmonic' as const,
        colorMode: 'spectrum' as const,
        customColor: frequencyToNeonHex(freq),
        glowIntensity: 1.35,
        volume: Number((0.72 - idx * 0.05).toFixed(2)),
        pan: Number((-0.5 + idx * 0.14).toFixed(2)),
        decay: 4.0,
        damping: 0.22,
        harmonics: 0.85,
        sustain: false,
        muted: false,
        solo: false,
      };
    }),
  },
  {
    id: 'ambient-neon-drone',
    name: 'Ambient Neon Drone',
    description: 'Cordas sustentadas em acorde menor com ressonância longa e atmosfera espacial.',
    category: 'ambient',
    builtIn: true,
    createdAt: NOW,
    updatedAt: NOW,
    master: { ...DEFAULT_MASTER_SETTINGS, reverbMix: 0.72, delayMix: 0.36, delayTime: 0.46, volume: 0.56 },
    strings: [
      { id: 'a-1', label: 'Drone C2', frequency: 65.41, lengthRatio: 1.0, thickness: 5.5, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(65.41), glowIntensity: 1.5, volume: 0.58, pan: -0.35, decay: 6.5, damping: 0.55, harmonics: 0.45, sustain: true, muted: false, solo: false },
      { id: 'a-2', label: 'Fifth G2', frequency: 98.0, lengthRatio: 0.9, thickness: 4.3, waveform: 'triangle', colorMode: 'spectrum', customColor: frequencyToNeonHex(98), glowIntensity: 1.4, volume: 0.48, pan: 0.28, decay: 6.0, damping: 0.5, harmonics: 0.5, sustain: true, muted: false, solo: false },
      { id: 'a-3', label: 'Minor Eb3', frequency: 155.56, lengthRatio: 0.78, thickness: 3.4, waveform: 'harmonic', colorMode: 'spectrum', customColor: frequencyToNeonHex(155.56), glowIntensity: 1.35, volume: 0.42, pan: -0.18, decay: 5.8, damping: 0.42, harmonics: 0.65, sustain: true, muted: false, solo: false },
      { id: 'a-4', label: 'Ninth D4', frequency: 293.66, lengthRatio: 0.66, thickness: 2.5, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(293.66), glowIntensity: 1.45, volume: 0.36, pan: 0.35, decay: 5.4, damping: 0.32, harmonics: 0.55, sustain: true, muted: false, solo: false },
      { id: 'a-5', label: 'Halo G5', frequency: 783.99, lengthRatio: 0.5, thickness: 1.8, waveform: 'sine', colorMode: 'spectrum', customColor: frequencyToNeonHex(783.99), glowIntensity: 1.55, volume: 0.28, pan: 0.0, decay: 5.2, damping: 0.2, harmonics: 0.4, sustain: true, muted: false, solo: false },
    ],
  },
];
