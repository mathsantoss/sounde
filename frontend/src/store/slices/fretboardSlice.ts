import type { StateCreator } from 'zustand';
import {
  FRETBOARD_INSTRUMENTS,
  frequencyToNeonHex,
  suggestedLengthForFrequency,
  suggestedThicknessForFrequency,
  type StringConfig,
} from '@sounde/shared';
import { sharedAudioEngine } from '@sounde/audio-engine';
import type { StudioState } from './types';

export type FretboardSlice = Pick<
  StudioState,
  'fretboardInstrument' | 'applyFretboardInstrument' | 'loadRealSong'
>;

export const createFretboardSlice: StateCreator<StudioState, [], [], FretboardSlice> = (set, get) => ({
  fretboardInstrument: 'single-coil',

  applyFretboardInstrument: (id) => {
    const spec =
      FRETBOARD_INSTRUMENTS.find((i) => i.id === id) ?? FRETBOARD_INSTRUMENTS[2];
    const realStrings: StringConfig[] = spec.strings.map((st, idx) => ({
      id: `${spec.id}-${idx}`,
      label: st.label,
      frequency: st.frequency,
      lengthRatio: Number((0.96 - idx * 0.05).toFixed(2)),
      thickness: st.thickness,
      waveform: 'karplus',
      colorMode: 'custom',
      customColor: st.color,
      glowIntensity: 1.35,
      volume: 0.82,
      pan: Number((-0.38 + (idx / Math.max(1, spec.strings.length - 1)) * 0.76).toFixed(2)),
      decay: spec.decay,
      damping: spec.damping,
      harmonics: spec.harmonics,
      sustain: false,
      muted: false,
      solo: false,
    }));
    sharedAudioEngine.stopAllDrones();
    set({
      fretboardInstrument: spec.id,
      strings: realStrings,
      selectedId: realStrings[0]?.id ?? null,
      activeSceneId: spec.id,
      activeSceneName: spec.label,
    });
    get().updateMaster({
      drive: spec.drive,
      lowpassCutoff: spec.lowpassCutoff,
    });
  },

  loadRealSong: async (song, autoPlay = false) => {
    const newStrings: StringConfig[] = song.stringFrequencies.map((item, idx) => ({
      id: `${song.id}-${idx}`,
      label: item.label,
      frequency: item.frequency,
      lengthRatio: suggestedLengthForFrequency(item.frequency),
      thickness: suggestedThicknessForFrequency(item.frequency),
      waveform: idx % 2 === 0 ? 'karplus' : 'harmonic',
      colorMode: 'spectrum',
      customColor: frequencyToNeonHex(item.frequency),
      glowIntensity: 1.35,
      volume: 0.72,
      pan: Number((-0.35 + (idx / Math.max(1, song.stringFrequencies.length - 1)) * 0.7).toFixed(2)),
      decay: 3.4,
      damping: 0.28,
      harmonics: 0.68,
      sustain: false,
      muted: false,
      solo: false,
    }));
    sharedAudioEngine.stopAllDrones();
    set({
      strings: newStrings,
      selectedId: newStrings[0]?.id ?? null,
      activeSceneId: song.id,
      activeSceneName: `${song.name} (${song.composer})`,
    });
    if (song.recommendedMaster) {
      get().updateMaster(song.recommendedMaster);
    }
    if (autoPlay) {
      await get().playTrack(song, false);
    }
  },
});
