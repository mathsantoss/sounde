import type { MasterSettings } from './schemas.js';

export interface AutoTrackStep {
  /** Normalized beat offset within the loop (0 .. loopBeats) */
  beat: number;
  /** Frequency in Hz (matched to nearest string for visual sync) */
  frequency: number;
  /** Strike velocity (0.2 .. 1.0) */
  velocity: number;
  /** Note duration hint in seconds */
  duration: number;
  /** Waveform used for the auto-layer voice */
  waveform: 'karplus' | 'harmonic' | 'sine' | 'triangle' | 'sawtooth';
  /** Stereo pan (-1 .. +1) */
  pan?: number;
}

export interface AutoAudioTrack {
  id: string;
  name: string;
  mood: string;
  bpm: number;
  loopBeats: number;
  color: string;
  description: string;
  /** Optional subtle procedural ambience layer */
  ambience: 'rain' | 'wind' | 'ocean' | 'vinyl' | 'cosmos' | 'none';
  /** Reference tuning (e.g. 432 Hz for meditation) */
  referencePitch: number;
  /** Optional built-in scene ID to match visuals */
  recommendedSceneId?: string;
  recommendedMaster?: Partial<MasterSettings>;
  steps: AutoTrackStep[];
}

export const AUTO_AUDIO_TRACKS: AutoAudioTrack[] = [
  {
    id: 'aurora-harp',
    name: 'Aurora Harp',
    mood: 'Etéreo',
    bpm: 78,
    loopBeats: 8,
    color: '#00e5ff',
    description: 'Arpejo suave em escala maior com reverb espacial e cordas cristalinas.',
    ambience: 'wind',
    referencePitch: 440,
    recommendedSceneId: 'full-spectrum-harp',
    recommendedMaster: { reverbMix: 0.56, delayMix: 0.28, delayTime: 0.36, lowpassCutoff: 15000 },
    steps: [
      { beat: 0, frequency: 130.81, velocity: 0.72, duration: 3.4, waveform: 'harmonic', pan: -0.3 },
      { beat: 0.5, frequency: 196.0, velocity: 0.62, duration: 2.8, waveform: 'karplus', pan: -0.1 },
      { beat: 1, frequency: 261.63, velocity: 0.7, duration: 2.6, waveform: 'karplus', pan: 0.1 },
      { beat: 1.5, frequency: 329.63, velocity: 0.64, duration: 2.5, waveform: 'harmonic', pan: 0.3 },
      { beat: 2, frequency: 392.0, velocity: 0.68, duration: 2.8, waveform: 'karplus', pan: 0.2 },
      { beat: 3, frequency: 493.88, velocity: 0.6, duration: 2.4, waveform: 'sine', pan: -0.2 },
      { beat: 3.5, frequency: 329.63, velocity: 0.56, duration: 2.2, waveform: 'karplus', pan: 0.15 },
      { beat: 4, frequency: 110.0, velocity: 0.76, duration: 3.6, waveform: 'harmonic', pan: -0.35 },
      { beat: 4.5, frequency: 164.81, velocity: 0.62, duration: 2.8, waveform: 'karplus', pan: -0.12 },
      { beat: 5, frequency: 220.0, velocity: 0.7, duration: 2.6, waveform: 'karplus', pan: 0.08 },
      { beat: 5.5, frequency: 329.63, velocity: 0.62, duration: 2.4, waveform: 'sine', pan: 0.28 },
      { beat: 6, frequency: 440.0, velocity: 0.7, duration: 2.9, waveform: 'harmonic', pan: 0.18 },
      { beat: 7, frequency: 523.25, velocity: 0.58, duration: 2.3, waveform: 'karplus', pan: -0.18 },
    ],
  },
  {
    id: 'cyber-pulse',
    name: 'Cyber Pulse',
    mood: 'Energia',
    bpm: 104,
    loopBeats: 8,
    color: '#ff2b6b',
    description: 'Sequência sintética pulsante em Drop D com ataque marcante e delay rítmico.',
    ambience: 'none',
    referencePitch: 440,
    recommendedSceneId: 'cyber-guitar-drop-d',
    recommendedMaster: { reverbMix: 0.28, delayMix: 0.34, delayTime: 0.28, drive: 0.24, lowpassCutoff: 11500 },
    steps: [
      { beat: 0, frequency: 73.42, velocity: 0.9, duration: 1.4, waveform: 'sawtooth', pan: -0.2 },
      { beat: 0.5, frequency: 146.83, velocity: 0.68, duration: 0.9, waveform: 'karplus', pan: 0.2 },
      { beat: 1, frequency: 220.0, velocity: 0.75, duration: 1.1, waveform: 'karplus', pan: -0.15 },
      { beat: 1.5, frequency: 146.83, velocity: 0.6, duration: 0.8, waveform: 'triangle', pan: 0.25 },
      { beat: 2, frequency: 73.42, velocity: 0.86, duration: 1.3, waveform: 'sawtooth', pan: -0.2 },
      { beat: 2.5, frequency: 261.63, velocity: 0.74, duration: 1.0, waveform: 'karplus', pan: 0.1 },
      { beat: 3, frequency: 293.66, velocity: 0.78, duration: 1.1, waveform: 'karplus', pan: 0.3 },
      { beat: 3.5, frequency: 220.0, velocity: 0.64, duration: 0.9, waveform: 'triangle', pan: -0.25 },
      { beat: 4, frequency: 87.31, velocity: 0.88, duration: 1.4, waveform: 'sawtooth', pan: -0.15 },
      { beat: 4.5, frequency: 174.61, velocity: 0.68, duration: 0.9, waveform: 'karplus', pan: 0.2 },
      { beat: 5, frequency: 261.63, velocity: 0.76, duration: 1.0, waveform: 'karplus', pan: -0.2 },
      { beat: 5.5, frequency: 329.63, velocity: 0.72, duration: 1.0, waveform: 'harmonic', pan: 0.28 },
      { beat: 6, frequency: 98.0, velocity: 0.86, duration: 1.4, waveform: 'sawtooth', pan: 0.0 },
      { beat: 6.5, frequency: 196.0, velocity: 0.7, duration: 0.9, waveform: 'karplus', pan: -0.25 },
      { beat: 7, frequency: 293.66, velocity: 0.8, duration: 1.1, waveform: 'karplus', pan: 0.2 },
      { beat: 7.5, frequency: 349.23, velocity: 0.72, duration: 1.0, waveform: 'harmonic', pan: 0.35 },
    ],
  },
  {
    id: 'meditation-432',
    name: 'Meditação 432 Hz',
    mood: 'Calma',
    bpm: 56,
    loopBeats: 8,
    color: '#00f59b',
    description: 'Afinação relaxante em 432 Hz com acordes profundos e decaimento longo.',
    ambience: 'wind',
    referencePitch: 432,
    recommendedSceneId: 'ambient-neon-drone',
    recommendedMaster: { reverbMix: 0.74, delayMix: 0.28, delayTime: 0.48, referencePitch: 432, lowpassCutoff: 8500 },
    steps: [
      { beat: 0, frequency: 65.41, velocity: 0.68, duration: 5.5, waveform: 'sine', pan: -0.25 },
      { beat: 0.2, frequency: 130.81, velocity: 0.56, duration: 5.0, waveform: 'harmonic', pan: 0.2 },
      { beat: 2, frequency: 196.0, velocity: 0.52, duration: 4.5, waveform: 'sine', pan: -0.15 },
      { beat: 3.5, frequency: 261.63, velocity: 0.48, duration: 4.2, waveform: 'triangle', pan: 0.28 },
      { beat: 4, frequency: 82.41, velocity: 0.62, duration: 5.5, waveform: 'sine', pan: -0.2 },
      { beat: 4.5, frequency: 164.81, velocity: 0.52, duration: 4.8, waveform: 'harmonic', pan: 0.15 },
      { beat: 6, frequency: 246.94, velocity: 0.46, duration: 4.0, waveform: 'sine', pan: -0.28 },
      { beat: 7, frequency: 329.63, velocity: 0.42, duration: 3.8, waveform: 'sine', pan: 0.22 },
    ],
  },
  {
    id: 'cosmos-drone',
    name: 'Cosmos Drone',
    mood: 'Espacial',
    bpm: 48,
    loopBeats: 8,
    color: '#b84dff',
    description: 'Sub-bass cósmico e sobretons harmônicos perfeitos para foco ou relaxamento.',
    ambience: 'wind',
    referencePitch: 440,
    recommendedSceneId: 'harmonic-series-lab',
    recommendedMaster: { reverbMix: 0.8, delayMix: 0.42, delayTime: 0.55, lowpassCutoff: 7200 },
    steps: [
      { beat: 0, frequency: 55.0, velocity: 0.78, duration: 6.8, waveform: 'sine', pan: 0.0 },
      { beat: 0.8, frequency: 110.0, velocity: 0.62, duration: 5.6, waveform: 'harmonic', pan: -0.3 },
      { beat: 2.2, frequency: 165.0, velocity: 0.55, duration: 5.0, waveform: 'harmonic', pan: 0.3 },
      { beat: 4.0, frequency: 220.0, velocity: 0.5, duration: 4.8, waveform: 'sine', pan: -0.2 },
      { beat: 5.4, frequency: 275.0, velocity: 0.44, duration: 4.4, waveform: 'harmonic', pan: 0.25 },
      { beat: 6.5, frequency: 330.0, velocity: 0.4, duration: 4.0, waveform: 'sine', pan: 0.0 },
    ],
  },
  {
    id: 'neon-rain',
    name: 'Neon Rain',
    mood: 'Lo-Fi',
    bpm: 92,
    loopBeats: 8,
    color: '#4d7cff',
    description: 'Gotas sonoras pentatônicas acompanhadas por textura sutil de chuva sintética.',
    ambience: 'rain',
    referencePitch: 440,
    recommendedSceneId: 'full-spectrum-harp',
    recommendedMaster: { reverbMix: 0.62, delayMix: 0.36, delayTime: 0.38, lowpassCutoff: 11000 },
    steps: [
      { beat: 0, frequency: 261.63, velocity: 0.6, duration: 2.4, waveform: 'karplus', pan: -0.4 },
      { beat: 0.75, frequency: 392.0, velocity: 0.52, duration: 2.0, waveform: 'sine', pan: 0.35 },
      { beat: 1.5, frequency: 329.63, velocity: 0.56, duration: 2.2, waveform: 'karplus', pan: -0.1 },
      { beat: 2.25, frequency: 523.25, velocity: 0.46, duration: 1.8, waveform: 'sine', pan: 0.45 },
      { beat: 3.0, frequency: 196.0, velocity: 0.62, duration: 2.6, waveform: 'harmonic', pan: -0.25 },
      { beat: 4.0, frequency: 293.66, velocity: 0.58, duration: 2.4, waveform: 'karplus', pan: 0.2 },
      { beat: 4.5, frequency: 440.0, velocity: 0.5, duration: 2.0, waveform: 'sine', pan: -0.35 },
      { beat: 5.5, frequency: 587.33, velocity: 0.42, duration: 1.7, waveform: 'sine', pan: 0.38 },
      { beat: 6.25, frequency: 392.0, velocity: 0.54, duration: 2.2, waveform: 'karplus', pan: -0.15 },
      { beat: 7.25, frequency: 659.25, velocity: 0.38, duration: 1.6, waveform: 'sine', pan: 0.3 },
    ],
  },
];
