import type { AutoAudioTrack } from './audioTracks.js';

export interface RealSongPreset extends AutoAudioTrack {
  composer: string;
  keySignature: string;
  /** Distinct real frequencies (Hz) to build matching neon strings */
  stringFrequencies: Array<{ label: string; frequency: number }>;
}

export const REAL_SONGS: RealSongPreset[] = [
  {
    id: 'kanye-runaway',
    name: 'Runaway (feat. Pusha T)',
    composer: 'Kanye West',
    keySignature: 'E Maior',
    mood: 'Icônico',
    bpm: 85,
    loopBeats: 32,
    color: '#ff2b6b',
    description: 'Intro completa de 8 compassos com o ritmo icônico de piano: 15 ataques em E seguidos pela descida D♯ → C♯ → A com baixos profundos.',
    ambience: 'vinyl',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.62, delayMix: 0.14, lowpassCutoff: 14500 },
    stringFrequencies: [
      { label: 'A2', frequency: 110.0 },
      { label: 'C#3', frequency: 138.59 },
      { label: 'D#3', frequency: 155.56 },
      { label: 'E3', frequency: 164.81 },
      { label: 'A3', frequency: 220.0 },
      { label: 'C#4', frequency: 277.18 },
      { label: 'D#4', frequency: 311.13 },
      { label: 'E4', frequency: 329.63 },
      { label: 'E5', frequency: 659.25 },
      { label: 'D#5', frequency: 622.25 },
      { label: 'C#5', frequency: 554.37 },
      { label: 'A4', frequency: 440.0 },
    ],
    steps: (() => {
      const steps: RealSongPreset['steps'] = [];
      // Bars 1-2: Iconic solitary high E pulse (quarter notes with human velocity feel)
      const soloE = [0, 1, 2, 3, 4, 5, 6, 7];
      soloE.forEach((b, i) => {
        steps.push({
          beat: b,
          frequency: 659.25, // E5
          velocity: i % 4 === 0 ? 0.84 : 0.68,
          duration: 1.35,
          waveform: 'harmonic',
          pan: 0.16,
        });
        // Subtle octave shimmer on accented beats
        if (i === 0 || i === 4) {
          steps.push({
            beat: b + 0.015,
            frequency: 329.63, // E4
            velocity: 0.42,
            duration: 2.6,
            waveform: 'sine',
            pan: -0.14,
          });
        }
      });

      // Bars 3-4: Tension builds on E -> D# -> C# -> A (signature rhythm)
      const bar34: Array<{ beat: number; high: number; low: number; acc: number }> = [
        { beat: 8, high: 659.25, low: 164.81, acc: 0.86 },
        { beat: 9, high: 659.25, low: 0, acc: 0.72 },
        { beat: 10, high: 659.25, low: 0, acc: 0.74 },
        { beat: 11, high: 659.25, low: 0, acc: 0.7 },
        { beat: 12, high: 659.25, low: 164.81, acc: 0.82 },
        { beat: 13, high: 659.25, low: 0, acc: 0.7 },
        { beat: 14, high: 659.25, low: 0, acc: 0.74 },
        { beat: 15, high: 622.25, low: 155.56, acc: 0.78 }, // D# anticipation
      ];
      for (const n of bar34) {
        steps.push({ beat: n.beat, frequency: n.high, velocity: n.acc, duration: 1.4, waveform: 'harmonic', pan: 0.14 });
        if (n.low > 0) {
          steps.push({ beat: n.beat + 0.01, frequency: n.low, velocity: 0.7, duration: 3.4, waveform: 'sine', pan: -0.28 });
        }
      }

      // Bars 5-8: Full descending iconic piano chordal groove (E -> D# -> C#m -> A)
      const grooveBars: Array<{
        start: number;
        top: number;
        bass: number;
        mid: number;
        fifth: number;
        hits: number[];
      }> = [
        // Bar 5: E
        { start: 16, top: 659.25, bass: 164.81, mid: 329.63, fifth: 246.94, hits: [0, 1, 2, 3, 3.5] },
        // Bar 6: D#
        { start: 20, top: 622.25, bass: 155.56, mid: 311.13, fifth: 246.94, hits: [0, 1, 2, 3, 3.5] },
        // Bar 7: C#m
        { start: 24, top: 554.37, bass: 138.59, mid: 277.18, fifth: 207.65, hits: [0, 1, 2, 3, 3.5] },
        // Bar 8: A resolution
        { start: 28, top: 440.0, bass: 110.0, mid: 220.0, fifth: 164.81, hits: [0, 1, 2, 3] },
      ];

      for (const bar of grooveBars) {
        // Deep bass + warm inner chord voices on downbeat
        steps.push({ beat: bar.start, frequency: bar.bass, velocity: 0.82, duration: 3.9, waveform: 'sine', pan: -0.32 });
        steps.push({ beat: bar.start + 0.02, frequency: bar.fifth, velocity: 0.56, duration: 3.2, waveform: 'harmonic', pan: -0.1 });
        steps.push({ beat: bar.start + 0.03, frequency: bar.mid, velocity: 0.62, duration: 3.2, waveform: 'harmonic', pan: 0.04 });

        // Syncopated bass pulse on beat 2.5
        steps.push({ beat: bar.start + 2.5, frequency: bar.bass, velocity: 0.64, duration: 1.4, waveform: 'sine', pan: -0.28 });

        // Repeating right-hand piano note with authentic off-beat bounce
        bar.hits.forEach((h, hi) => {
          const isLead = hi === 0;
          const isSync = h === 3.5;
          steps.push({
            beat: bar.start + h,
            frequency: bar.top,
            velocity: isLead ? 0.86 : isSync ? 0.62 : 0.72,
            duration: isSync ? 0.9 : 1.35,
            waveform: 'harmonic',
            pan: 0.18,
          });
        });
      }

      return steps;
    })(),
  },
  {
    id: 'interstellar-cornfield',
    name: 'Cornfield Chase (Interstellar)',
    composer: 'Hans Zimmer',
    keySignature: 'A Menor',
    mood: 'Cinematográfico',
    bpm: 96,
    loopBeats: 16,
    color: '#00e5ff',
    description: 'Arpejo espacial crescente de órgão e piano em Lá menor.',
    ambience: 'cosmos',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.72, delayMix: 0.24, lowpassCutoff: 14500 },
    stringFrequencies: [
      { label: 'A3', frequency: 220.0 },
      { label: 'B3', frequency: 246.94 },
      { label: 'C4', frequency: 261.63 },
      { label: 'D4', frequency: 293.66 },
      { label: 'E4', frequency: 329.63 },
      { label: 'G4', frequency: 392.0 },
      { label: 'A4', frequency: 440.0 },
      { label: 'E5', frequency: 659.25 },
    ],
    steps: [
      { beat: 0, frequency: 220.0, velocity: 0.66, duration: 2.6, waveform: 'sine', pan: -0.25 },
      { beat: 0.5, frequency: 440.0, velocity: 0.64, duration: 1.2, waveform: 'harmonic', pan: 0.1 },
      { beat: 1, frequency: 329.63, velocity: 0.58, duration: 1.2, waveform: 'harmonic', pan: -0.1 },
      { beat: 1.5, frequency: 440.0, velocity: 0.64, duration: 1.2, waveform: 'harmonic', pan: 0.12 },
      { beat: 2, frequency: 261.63, velocity: 0.6, duration: 1.4, waveform: 'harmonic', pan: -0.15 },
      { beat: 2.5, frequency: 440.0, velocity: 0.64, duration: 1.2, waveform: 'harmonic', pan: 0.12 },
      { beat: 3, frequency: 329.63, velocity: 0.58, duration: 1.2, waveform: 'harmonic', pan: -0.08 },
      { beat: 3.5, frequency: 440.0, velocity: 0.66, duration: 1.2, waveform: 'harmonic', pan: 0.15 },
      { beat: 4, frequency: 246.94, velocity: 0.68, duration: 2.6, waveform: 'sine', pan: -0.22 },
      { beat: 4.5, frequency: 440.0, velocity: 0.66, duration: 1.2, waveform: 'harmonic', pan: 0.12 },
      { beat: 5, frequency: 329.63, velocity: 0.6, duration: 1.2, waveform: 'harmonic', pan: -0.06 },
      { beat: 5.5, frequency: 440.0, velocity: 0.66, duration: 1.2, waveform: 'harmonic', pan: 0.14 },
      { beat: 6, frequency: 293.66, velocity: 0.64, duration: 1.6, waveform: 'harmonic', pan: -0.12 },
      { beat: 6.5, frequency: 440.0, velocity: 0.68, duration: 1.2, waveform: 'harmonic', pan: 0.16 },
      { beat: 7, frequency: 392.0, velocity: 0.72, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 8, frequency: 220.0, velocity: 0.7, duration: 3.0, waveform: 'sine', pan: -0.25 },
      { beat: 8.5, frequency: 659.25, velocity: 0.76, duration: 1.8, waveform: 'harmonic', pan: 0.22 },
      { beat: 9.5, frequency: 440.0, velocity: 0.68, duration: 1.4, waveform: 'harmonic', pan: 0.08 },
      { beat: 10.5, frequency: 659.25, velocity: 0.76, duration: 1.8, waveform: 'harmonic', pan: 0.22 },
      { beat: 12, frequency: 261.63, velocity: 0.7, duration: 3.2, waveform: 'sine', pan: -0.2 },
      { beat: 12.5, frequency: 440.0, velocity: 0.72, duration: 2.0, waveform: 'harmonic', pan: 0.12 },
      { beat: 14, frequency: 392.0, velocity: 0.74, duration: 2.2, waveform: 'harmonic', pan: 0.18 },
    ],
  },
  {
    id: 'satie-gymnopedie-1',
    name: 'Gymnopédie No. 1',
    composer: 'Erik Satie',
    keySignature: 'D Maior',
    mood: 'Sonhador',
    bpm: 74,
    loopBeats: 16,
    color: '#4d7cff',
    description: 'Acordes suspensos lentos e melancólicos em Ré maior com cauda suave.',
    ambience: 'rain',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.66, delayMix: 0.18, lowpassCutoff: 11200 },
    stringFrequencies: [
      { label: 'G3', frequency: 196.0 },
      { label: 'D3', frequency: 146.83 },
      { label: 'B3', frequency: 246.94 },
      { label: 'F#4', frequency: 369.99 },
      { label: 'A4', frequency: 440.0 },
      { label: 'B4', frequency: 493.88 },
      { label: 'C#5', frequency: 554.37 },
      { label: 'F#5', frequency: 739.99 },
    ],
    steps: [
      { beat: 0, frequency: 196.0, velocity: 0.56, duration: 3.4, waveform: 'sine', pan: -0.3 },
      { beat: 1, frequency: 246.94, velocity: 0.46, duration: 2.8, waveform: 'harmonic', pan: -0.1 },
      { beat: 1.02, frequency: 369.99, velocity: 0.48, duration: 2.8, waveform: 'harmonic', pan: 0.08 },
      { beat: 1.04, frequency: 493.88, velocity: 0.46, duration: 2.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 3, frequency: 146.83, velocity: 0.56, duration: 3.4, waveform: 'sine', pan: -0.3 },
      { beat: 4, frequency: 369.99, velocity: 0.48, duration: 2.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 4.02, frequency: 440.0, velocity: 0.48, duration: 2.8, waveform: 'harmonic', pan: 0.15 },
      { beat: 4.04, frequency: 554.37, velocity: 0.5, duration: 2.8, waveform: 'harmonic', pan: 0.22 },
      { beat: 6, frequency: 196.0, velocity: 0.56, duration: 3.2, waveform: 'sine', pan: -0.3 },
      { beat: 7, frequency: 739.99, velocity: 0.58, duration: 3.2, waveform: 'harmonic', pan: 0.24 },
      { beat: 9, frequency: 146.83, velocity: 0.54, duration: 3.2, waveform: 'sine', pan: -0.3 },
      { beat: 10, frequency: 659.25, velocity: 0.56, duration: 2.8, waveform: 'harmonic', pan: 0.18 },
      { beat: 12, frequency: 554.37, velocity: 0.54, duration: 2.8, waveform: 'harmonic', pan: 0.14 },
      { beat: 14, frequency: 493.88, velocity: 0.54, duration: 3.2, waveform: 'harmonic', pan: 0.1 },
    ],
  },
  {
    id: 'canon-in-d',
    name: 'Canon em D',
    composer: 'Pachelbel',
    keySignature: 'D Maior',
    mood: 'Clássico',
    bpm: 72,
    loopBeats: 8,
    color: '#ffbe0b',
    description: 'Progressão harmônica icônica I–V–vi–iii–IV–I–IV–V em frequências reais.',
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.48, delayMix: 0.18, lowpassCutoff: 15500 },
    stringFrequencies: [
      { label: 'D3', frequency: 146.83 },
      { label: 'A3', frequency: 220.0 },
      { label: 'B3', frequency: 246.94 },
      { label: 'F#4', frequency: 369.99 },
      { label: 'G4', frequency: 392.0 },
      { label: 'D5', frequency: 587.33 },
      { label: 'F#5', frequency: 739.99 },
    ],
    steps: [
      { beat: 0, frequency: 146.83, velocity: 0.76, duration: 2.4, waveform: 'harmonic', pan: -0.3 },
      { beat: 0.1, frequency: 739.99, velocity: 0.62, duration: 1.8, waveform: 'karplus', pan: 0.25 },
      { beat: 1, frequency: 220.0, velocity: 0.72, duration: 2.0, waveform: 'harmonic', pan: -0.2 },
      { beat: 1.1, frequency: 659.25, velocity: 0.6, duration: 1.8, waveform: 'karplus', pan: 0.2 },
      { beat: 2, frequency: 246.94, velocity: 0.74, duration: 2.0, waveform: 'harmonic', pan: -0.1 },
      { beat: 2.1, frequency: 587.33, velocity: 0.62, duration: 1.8, waveform: 'karplus', pan: 0.15 },
      { beat: 3, frequency: 185.0, velocity: 0.7, duration: 2.0, waveform: 'harmonic', pan: -0.25 },
      { beat: 3.1, frequency: 554.37, velocity: 0.58, duration: 1.7, waveform: 'karplus', pan: 0.25 },
      { beat: 4, frequency: 196.0, velocity: 0.76, duration: 2.2, waveform: 'harmonic', pan: -0.2 },
      { beat: 4.1, frequency: 493.88, velocity: 0.64, duration: 1.8, waveform: 'karplus', pan: 0.18 },
      { beat: 5, frequency: 146.83, velocity: 0.72, duration: 2.0, waveform: 'harmonic', pan: -0.3 },
      { beat: 5.1, frequency: 440.0, velocity: 0.6, duration: 1.7, waveform: 'karplus', pan: 0.22 },
      { beat: 6, frequency: 196.0, velocity: 0.74, duration: 2.0, waveform: 'harmonic', pan: -0.15 },
      { beat: 6.1, frequency: 493.88, velocity: 0.62, duration: 1.7, waveform: 'karplus', pan: 0.18 },
      { beat: 7, frequency: 220.0, velocity: 0.76, duration: 2.2, waveform: 'harmonic', pan: 0.0 },
      { beat: 7.1, frequency: 554.37, velocity: 0.64, duration: 1.9, waveform: 'karplus', pan: 0.28 },
    ],
  },
  {
    id: 'fur-elise',
    name: 'Für Elise',
    composer: 'Beethoven',
    keySignature: 'A Menor',
    mood: 'Clássico',
    bpm: 120,
    loopBeats: 8,
    color: '#b84dff',
    description: 'Motivo célebre em Lá menor com alternância cromática Mi–Ré♯–Mi.',
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.42, delayMix: 0.14, lowpassCutoff: 14800 },
    stringFrequencies: [
      { label: 'A3', frequency: 220.0 },
      { label: 'B3', frequency: 246.94 },
      { label: 'C4', frequency: 261.63 },
      { label: 'D#5', frequency: 622.25 },
      { label: 'E5', frequency: 659.25 },
      { label: 'B4', frequency: 493.88 },
      { label: 'D5', frequency: 587.33 },
      { label: 'C5', frequency: 523.25 },
    ],
    steps: [
      { beat: 0, frequency: 659.25, velocity: 0.72, duration: 0.9, waveform: 'karplus', pan: 0.15 },
      { beat: 0.5, frequency: 622.25, velocity: 0.66, duration: 0.9, waveform: 'karplus', pan: 0.1 },
      { beat: 1, frequency: 659.25, velocity: 0.72, duration: 0.9, waveform: 'karplus', pan: 0.15 },
      { beat: 1.5, frequency: 622.25, velocity: 0.66, duration: 0.9, waveform: 'karplus', pan: 0.1 },
      { beat: 2, frequency: 659.25, velocity: 0.72, duration: 0.9, waveform: 'karplus', pan: 0.15 },
      { beat: 2.5, frequency: 493.88, velocity: 0.68, duration: 1.0, waveform: 'karplus', pan: 0.0 },
      { beat: 3, frequency: 587.33, velocity: 0.68, duration: 1.0, waveform: 'karplus', pan: -0.1 },
      { beat: 3.5, frequency: 523.25, velocity: 0.7, duration: 1.0, waveform: 'karplus', pan: -0.15 },
      { beat: 4, frequency: 440.0, velocity: 0.78, duration: 2.2, waveform: 'harmonic', pan: -0.2 },
      { beat: 4.1, frequency: 220.0, velocity: 0.65, duration: 2.4, waveform: 'sine', pan: -0.35 },
      { beat: 5.5, frequency: 261.63, velocity: 0.6, duration: 1.2, waveform: 'karplus', pan: -0.1 },
      { beat: 6, frequency: 329.63, velocity: 0.64, duration: 1.2, waveform: 'karplus', pan: 0.05 },
      { beat: 6.5, frequency: 440.0, velocity: 0.68, duration: 1.4, waveform: 'karplus', pan: 0.15 },
      { beat: 7, frequency: 493.88, velocity: 0.74, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
    ],
  },
  {
    id: 'ode-to-joy',
    name: 'Ode à Alegria',
    composer: 'Beethoven',
    keySignature: 'C Maior',
    mood: 'Luminoso',
    bpm: 112,
    loopBeats: 8,
    color: '#00e5ff',
    description: 'Tema universal da 9ª Sinfonia em frequências puras de Dó maior.',
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.36, delayMix: 0.12, lowpassCutoff: 16000 },
    stringFrequencies: [
      { label: 'C4', frequency: 261.63 },
      { label: 'D4', frequency: 293.66 },
      { label: 'E4', frequency: 329.63 },
      { label: 'F4', frequency: 349.23 },
      { label: 'G4', frequency: 392.0 },
    ],
    steps: [
      { beat: 0, frequency: 329.63, velocity: 0.74, duration: 1.2, waveform: 'karplus', pan: 0.0 },
      { beat: 0.5, frequency: 329.63, velocity: 0.72, duration: 1.2, waveform: 'karplus', pan: 0.0 },
      { beat: 1, frequency: 349.23, velocity: 0.74, duration: 1.2, waveform: 'karplus', pan: 0.1 },
      { beat: 1.5, frequency: 392.0, velocity: 0.78, duration: 1.2, waveform: 'karplus', pan: 0.2 },
      { beat: 2, frequency: 392.0, velocity: 0.76, duration: 1.2, waveform: 'karplus', pan: 0.2 },
      { beat: 2.5, frequency: 349.23, velocity: 0.72, duration: 1.2, waveform: 'karplus', pan: 0.1 },
      { beat: 3, frequency: 329.63, velocity: 0.72, duration: 1.2, waveform: 'karplus', pan: 0.0 },
      { beat: 3.5, frequency: 293.66, velocity: 0.7, duration: 1.2, waveform: 'karplus', pan: -0.1 },
      { beat: 4, frequency: 261.63, velocity: 0.74, duration: 1.2, waveform: 'karplus', pan: -0.2 },
      { beat: 4.5, frequency: 261.63, velocity: 0.72, duration: 1.2, waveform: 'karplus', pan: -0.2 },
      { beat: 5, frequency: 293.66, velocity: 0.74, duration: 1.2, waveform: 'karplus', pan: -0.1 },
      { beat: 5.5, frequency: 329.63, velocity: 0.76, duration: 1.2, waveform: 'karplus', pan: 0.0 },
      { beat: 6, frequency: 329.63, velocity: 0.76, duration: 1.4, waveform: 'harmonic', pan: 0.05 },
      { beat: 6.75, frequency: 293.66, velocity: 0.68, duration: 1.1, waveform: 'karplus', pan: -0.1 },
      { beat: 7, frequency: 293.66, velocity: 0.72, duration: 1.8, waveform: 'harmonic', pan: -0.1 },
    ],
  },
  {
    id: 'clair-de-lune',
    name: 'Clair de Lune',
    composer: 'Debussy',
    keySignature: 'Db Maior',
    mood: 'Sonhador',
    bpm: 60,
    loopBeats: 8,
    color: '#4d7cff',
    description: 'Acordes impressionistas suaves em Ré♭ maior com cauda longa de reverb.',
    ambience: 'wind',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.68, delayMix: 0.24, lowpassCutoff: 10500 },
    stringFrequencies: [
      { label: 'Db3', frequency: 138.59 },
      { label: 'Ab3', frequency: 207.65 },
      { label: 'F4', frequency: 349.23 },
      { label: 'Ab4', frequency: 415.3 },
      { label: 'Db5', frequency: 554.37 },
      { label: 'F5', frequency: 698.46 },
    ],
    steps: [
      { beat: 0, frequency: 138.59, velocity: 0.58, duration: 4.2, waveform: 'sine', pan: -0.3 },
      { beat: 0.4, frequency: 349.23, velocity: 0.52, duration: 3.8, waveform: 'harmonic', pan: -0.1 },
      { beat: 1, frequency: 698.46, velocity: 0.56, duration: 3.6, waveform: 'sine', pan: 0.25 },
      { beat: 2.2, frequency: 554.37, velocity: 0.54, duration: 3.5, waveform: 'harmonic', pan: 0.15 },
      { beat: 3.5, frequency: 415.3, velocity: 0.5, duration: 3.2, waveform: 'sine', pan: -0.15 },
      { beat: 4.5, frequency: 207.65, velocity: 0.56, duration: 4.0, waveform: 'sine', pan: -0.25 },
      { beat: 5.5, frequency: 554.37, velocity: 0.52, duration: 3.6, waveform: 'harmonic', pan: 0.18 },
      { beat: 6.5, frequency: 466.16, velocity: 0.5, duration: 3.4, waveform: 'sine', pan: 0.08 },
    ],
  },
  {
    id: 'bach-prelude-c',
    name: 'Prelude in C (BWV 846)',
    composer: 'J.S. Bach',
    keySignature: 'C Maior',
    mood: 'Clássico',
    bpm: 76,
    loopBeats: 32,
    color: '#00e5ff',
    description: 'Arpejos cristalinos do Cravo Bem Temperado — ideal para cordas neon e voice leading.',
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.52, delayMix: 0.14, lowpassCutoff: 15800 },
    stringFrequencies: [
      { label: 'C4', frequency: 261.63 },
      { label: 'E4', frequency: 329.63 },
      { label: 'G4', frequency: 392.0 },
      { label: 'C5', frequency: 523.25 },
      { label: 'E5', frequency: 659.25 },
      { label: 'D4', frequency: 293.66 },
      { label: 'A4', frequency: 440.0 },
      { label: 'F4', frequency: 349.23 },
      { label: 'B3', frequency: 246.94 },
    ],
    steps: (() => {
      // 8 iconic measures of Bach's Prelude in C major (C -> Dm7/C -> G7/B -> C -> Am/C -> D7/C -> G/B -> Cmaj7/B)
      const bars: number[][] = [
        [261.63, 329.63, 392.0, 523.25, 659.25],
        [261.63, 293.66, 440.0, 587.33, 698.46],
        [246.94, 293.66, 392.0, 587.33, 698.46],
        [261.63, 329.63, 392.0, 523.25, 659.25],
        [261.63, 329.63, 440.0, 659.25, 880.0],
        [261.63, 293.66, 369.99, 440.0, 587.33],
        [246.94, 293.66, 392.0, 587.33, 783.99],
        [246.94, 261.63, 329.63, 392.0, 523.25],
      ];
      const pattern = [0, 1, 2, 3, 4, 2, 3, 4];
      const out: RealSongPreset['steps'] = [];
      bars.forEach((chord, bi) => {
        pattern.forEach((idx, pi) => {
          const freq = chord[idx];
          out.push({
            beat: bi * 4 + pi * 0.5,
            frequency: freq,
            velocity: pi === 0 ? 0.68 : 0.56,
            duration: pi === 0 ? 3.8 : 1.6,
            waveform: pi === 0 ? 'sine' : 'harmonic',
            pan: Number((((idx / 4) - 0.5) * 0.5).toFixed(2)),
          });
        });
      });
      return out;
    })(),
  },
  {
    id: 'chopin-nocturne',
    name: 'Nocturne Op.9 No.2',
    composer: 'Chopin',
    keySignature: 'Eb Maior',
    mood: 'Romântico',
    bpm: 66,
    loopBeats: 24,
    color: '#ff2b6b',
    description: 'Tema completo de 24 tempos com baixo valsa em Mi♭ maior e melodia expressiva.',
    ambience: 'vinyl',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.56, delayMix: 0.2, lowpassCutoff: 11500 },
    stringFrequencies: [
      { label: 'Eb3', frequency: 155.56 },
      { label: 'G3', frequency: 196.0 },
      { label: 'Bb3', frequency: 233.08 },
      { label: 'G4', frequency: 392.0 },
      { label: 'Bb4', frequency: 466.16 },
      { label: 'C5', frequency: 523.25 },
      { label: 'D5', frequency: 587.33 },
      { label: 'Eb5', frequency: 622.25 },
      { label: 'F5', frequency: 698.46 },
      { label: 'G5', frequency: 783.99 },
    ],
    steps: [
      // Compassos 1-2: Eb -> G7
      { beat: 0, frequency: 155.56, velocity: 0.62, duration: 3.6, waveform: 'sine', pan: -0.35 },
      { beat: 0.2, frequency: 466.16, velocity: 0.56, duration: 2.2, waveform: 'harmonic', pan: 0.15 },
      { beat: 1, frequency: 233.08, velocity: 0.45, duration: 2.2, waveform: 'sine', pan: -0.25 },
      { beat: 1.5, frequency: 783.99, velocity: 0.68, duration: 3.2, waveform: 'harmonic', pan: 0.25 },
      { beat: 2, frequency: 311.13, velocity: 0.44, duration: 2.0, waveform: 'sine', pan: -0.15 },
      { beat: 3, frequency: 196.0, velocity: 0.58, duration: 3.4, waveform: 'sine', pan: -0.3 },
      { beat: 3.2, frequency: 698.46, velocity: 0.6, duration: 2.0, waveform: 'harmonic', pan: 0.18 },
      { beat: 4, frequency: 293.66, velocity: 0.44, duration: 2.0, waveform: 'sine', pan: -0.2 },
      { beat: 4.5, frequency: 783.99, velocity: 0.62, duration: 1.8, waveform: 'harmonic', pan: 0.22 },
      { beat: 5, frequency: 698.46, velocity: 0.58, duration: 1.8, waveform: 'harmonic', pan: 0.16 },
      // Compassos 3-4: Cm -> Fm -> Bb7
      { beat: 6, frequency: 130.81, velocity: 0.62, duration: 3.6, waveform: 'sine', pan: -0.35 },
      { beat: 6.1, frequency: 622.25, velocity: 0.64, duration: 2.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 7, frequency: 233.08, velocity: 0.44, duration: 2.0, waveform: 'sine', pan: -0.22 },
      { beat: 8, frequency: 587.33, velocity: 0.58, duration: 2.0, waveform: 'harmonic', pan: 0.12 },
      { beat: 9, frequency: 174.61, velocity: 0.6, duration: 3.2, waveform: 'sine', pan: -0.3 },
      { beat: 9.1, frequency: 523.25, velocity: 0.62, duration: 2.8, waveform: 'harmonic', pan: 0.15 },
      { beat: 10.5, frequency: 466.16, velocity: 0.56, duration: 2.2, waveform: 'harmonic', pan: 0.08 },
      { beat: 11.2, frequency: 523.25, velocity: 0.56, duration: 2.0, waveform: 'harmonic', pan: 0.1 },
      // Compassos 5-6: Eb -> Bb7 -> Eb
      { beat: 12, frequency: 155.56, velocity: 0.64, duration: 3.8, waveform: 'sine', pan: -0.35 },
      { beat: 12.15, frequency: 622.25, velocity: 0.66, duration: 2.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 13.5, frequency: 783.99, velocity: 0.7, duration: 3.0, waveform: 'harmonic', pan: 0.28 },
      { beat: 15, frequency: 233.08, velocity: 0.6, duration: 3.2, waveform: 'sine', pan: -0.25 },
      { beat: 15.2, frequency: 698.46, velocity: 0.62, duration: 2.4, waveform: 'harmonic', pan: 0.18 },
      { beat: 16.5, frequency: 587.33, velocity: 0.58, duration: 2.2, waveform: 'harmonic', pan: 0.1 },
      { beat: 18, frequency: 155.56, velocity: 0.62, duration: 4.5, waveform: 'sine', pan: -0.35 },
      { beat: 18.2, frequency: 466.16, velocity: 0.58, duration: 3.6, waveform: 'harmonic', pan: 0.12 },
      { beat: 19.5, frequency: 523.25, velocity: 0.56, duration: 3.2, waveform: 'harmonic', pan: 0.16 },
      { beat: 21, frequency: 392.0, velocity: 0.6, duration: 4.2, waveform: 'harmonic', pan: 0.05 },
      { beat: 21.1, frequency: 155.56, velocity: 0.52, duration: 4.2, waveform: 'sine', pan: -0.3 },
    ],
  },
  {
    id: 'beethoven-moonlight',
    name: 'Moonlight Sonata (1º Mov.)',
    composer: 'Beethoven',
    keySignature: 'C# Menor',
    mood: 'Cinematográfico',
    bpm: 56,
    loopBeats: 24,
    color: '#6366f1',
    description: 'Arpejos hipnóticos em tercinas da Sonata ao Luar de Beethoven.',
    ambience: 'rain',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.64, delayMix: 0.22, lowpassCutoff: 9800 },
    stringFrequencies: [
      { label: 'C#3', frequency: 138.59 },
      { label: 'B2', frequency: 123.47 },
      { label: 'G#3', frequency: 207.65 },
      { label: 'C#4', frequency: 277.18 },
      { label: 'E4', frequency: 329.63 },
      { label: 'F#4', frequency: 369.99 },
      { label: 'G#4', frequency: 415.3 },
      { label: 'A4', frequency: 440.0 },
    ],
    steps: [
      // C#m
      { beat: 0, frequency: 138.59, velocity: 0.62, duration: 4.2, waveform: 'sine', pan: -0.35 },
      { beat: 0.05, frequency: 207.65, velocity: 0.48, duration: 1.8, waveform: 'harmonic', pan: -0.15 },
      { beat: 1, frequency: 277.18, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 2, frequency: 329.63, velocity: 0.54, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 3, frequency: 207.65, velocity: 0.48, duration: 1.8, waveform: 'harmonic', pan: -0.15 },
      { beat: 4, frequency: 277.18, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 5, frequency: 329.63, velocity: 0.56, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
      // C#m/B
      { beat: 6, frequency: 123.47, velocity: 0.62, duration: 4.2, waveform: 'sine', pan: -0.35 },
      { beat: 6.05, frequency: 207.65, velocity: 0.48, duration: 1.8, waveform: 'harmonic', pan: -0.15 },
      { beat: 7, frequency: 277.18, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 8, frequency: 329.63, velocity: 0.54, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
      { beat: 9, frequency: 207.65, velocity: 0.48, duration: 1.8, waveform: 'harmonic', pan: -0.15 },
      { beat: 10, frequency: 277.18, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 11, frequency: 329.63, velocity: 0.56, duration: 1.8, waveform: 'harmonic', pan: 0.2 },
      // A
      { beat: 12, frequency: 110.0, velocity: 0.64, duration: 4.0, waveform: 'sine', pan: -0.35 },
      { beat: 12.05, frequency: 220.0, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: -0.1 },
      { beat: 13, frequency: 277.18, velocity: 0.52, duration: 1.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 14, frequency: 329.63, velocity: 0.56, duration: 1.8, waveform: 'harmonic', pan: 0.22 },
      { beat: 15, frequency: 220.0, velocity: 0.5, duration: 1.8, waveform: 'harmonic', pan: -0.1 },
      { beat: 16, frequency: 293.66, velocity: 0.52, duration: 1.8, waveform: 'harmonic', pan: 0.1 },
      { beat: 17, frequency: 369.99, velocity: 0.58, duration: 2.0, waveform: 'harmonic', pan: 0.25 },
      // G#7 -> melodia G#4
      { beat: 18, frequency: 103.83, velocity: 0.62, duration: 4.5, waveform: 'sine', pan: -0.35 },
      { beat: 18.05, frequency: 207.65, velocity: 0.5, duration: 2.0, waveform: 'harmonic', pan: -0.12 },
      { beat: 19, frequency: 246.94, velocity: 0.52, duration: 2.0, waveform: 'harmonic', pan: 0.05 },
      { beat: 20, frequency: 415.3, velocity: 0.68, duration: 3.4, waveform: 'harmonic', pan: 0.25 },
      { beat: 21, frequency: 207.65, velocity: 0.48, duration: 2.0, waveform: 'harmonic', pan: -0.12 },
      { beat: 22, frequency: 415.3, velocity: 0.62, duration: 2.2, waveform: 'harmonic', pan: 0.25 },
      { beat: 23, frequency: 440.0, velocity: 0.64, duration: 2.4, waveform: 'harmonic', pan: 0.28 },
    ],
  },
  {
    id: 'chopin-prelude-em',
    name: 'Prelúdio Op.28 No.4',
    composer: 'Chopin',
    keySignature: 'E Menor',
    mood: 'Melancólico',
    bpm: 58,
    loopBeats: 16,
    color: '#a855f7',
    description: 'Acordes descendentes dramáticos de Chopin em Mi menor.',
    ambience: 'vinyl',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.58, delayMix: 0.16, lowpassCutoff: 9600 },
    stringFrequencies: [
      { label: 'G3', frequency: 196.0 },
      { label: 'B3', frequency: 246.94 },
      { label: 'E4', frequency: 329.63 },
      { label: 'B4', frequency: 493.88 },
      { label: 'C5', frequency: 523.25 },
      { label: 'A4', frequency: 440.0 },
    ],
    steps: [
      { beat: 0, frequency: 523.25, velocity: 0.58, duration: 1.6, waveform: 'harmonic', pan: 0.15 },
      { beat: 0.5, frequency: 493.88, velocity: 0.62, duration: 3.4, waveform: 'harmonic', pan: 0.2 },
      { beat: 0.5, frequency: 196.0, velocity: 0.5, duration: 3.0, waveform: 'sine', pan: -0.25 },
      { beat: 0.5, frequency: 329.63, velocity: 0.46, duration: 3.0, waveform: 'sine', pan: 0.0 },
      { beat: 2.5, frequency: 185.0, velocity: 0.48, duration: 3.0, waveform: 'sine', pan: -0.25 },
      { beat: 2.5, frequency: 329.63, velocity: 0.46, duration: 3.0, waveform: 'sine', pan: 0.0 },
      { beat: 4.5, frequency: 440.0, velocity: 0.6, duration: 3.2, waveform: 'harmonic', pan: 0.18 },
      { beat: 4.5, frequency: 174.61, velocity: 0.5, duration: 3.0, waveform: 'sine', pan: -0.25 },
      { beat: 4.5, frequency: 261.63, velocity: 0.46, duration: 3.0, waveform: 'sine', pan: 0.0 },
      { beat: 6.5, frequency: 440.0, velocity: 0.58, duration: 2.8, waveform: 'harmonic', pan: 0.16 },
      { beat: 6.5, frequency: 164.81, velocity: 0.5, duration: 3.0, waveform: 'sine', pan: -0.28 },
      { beat: 8.5, frequency: 493.88, velocity: 0.6, duration: 3.2, waveform: 'harmonic', pan: 0.18 },
      { beat: 8.5, frequency: 164.81, velocity: 0.52, duration: 3.0, waveform: 'sine', pan: -0.28 },
      { beat: 10.5, frequency: 392.0, velocity: 0.58, duration: 3.0, waveform: 'harmonic', pan: 0.14 },
      { beat: 10.5, frequency: 146.83, velocity: 0.5, duration: 3.0, waveform: 'sine', pan: -0.28 },
      { beat: 12.5, frequency: 329.63, velocity: 0.62, duration: 3.8, waveform: 'harmonic', pan: 0.05 },
      { beat: 12.5, frequency: 164.81, velocity: 0.54, duration: 3.8, waveform: 'sine', pan: -0.3 },
    ],
  },
  {
    id: 'vivaldi-spring',
    name: 'Primavera — Vivaldi',
    composer: 'Vivaldi',
    keySignature: 'E Maior',
    mood: 'Vibrante',
    bpm: 108,
    loopBeats: 8,
    color: '#00f59b',
    description: 'Tema luminoso e saltitante das Quatro Estações em Mi maior.',
    ambience: 'none',
    referencePitch: 440,
    recommendedMaster: { reverbMix: 0.34, delayMix: 0.16, lowpassCutoff: 16500 },
    stringFrequencies: [
      { label: 'E4', frequency: 329.63 },
      { label: 'G#4', frequency: 415.3 },
      { label: 'B4', frequency: 493.88 },
      { label: 'A4', frequency: 440.0 },
      { label: 'F#4', frequency: 369.99 },
    ],
    steps: [
      { beat: 0, frequency: 329.63, velocity: 0.78, duration: 1.4, waveform: 'karplus', pan: -0.2 },
      { beat: 0.5, frequency: 415.3, velocity: 0.76, duration: 1.0, waveform: 'karplus', pan: 0.0 },
      { beat: 1, frequency: 415.3, velocity: 0.74, duration: 1.0, waveform: 'karplus', pan: 0.0 },
      { beat: 1.5, frequency: 415.3, velocity: 0.74, duration: 1.0, waveform: 'karplus', pan: 0.0 },
      { beat: 2, frequency: 369.99, velocity: 0.68, duration: 0.9, waveform: 'karplus', pan: -0.1 },
      { beat: 2.25, frequency: 329.63, velocity: 0.66, duration: 0.9, waveform: 'karplus', pan: -0.2 },
      { beat: 2.5, frequency: 493.88, velocity: 0.8, duration: 1.8, waveform: 'harmonic', pan: 0.25 },
      { beat: 4, frequency: 493.88, velocity: 0.72, duration: 0.9, waveform: 'karplus', pan: 0.2 },
      { beat: 4.5, frequency: 440.0, velocity: 0.7, duration: 0.9, waveform: 'karplus', pan: 0.1 },
      { beat: 5, frequency: 415.3, velocity: 0.74, duration: 1.1, waveform: 'karplus', pan: 0.0 },
      { beat: 5.5, frequency: 415.3, velocity: 0.72, duration: 1.0, waveform: 'karplus', pan: 0.0 },
      { beat: 6, frequency: 369.99, velocity: 0.7, duration: 1.0, waveform: 'karplus', pan: -0.1 },
      { beat: 6.5, frequency: 329.63, velocity: 0.78, duration: 1.8, waveform: 'harmonic', pan: -0.2 },
    ],
  },
];
