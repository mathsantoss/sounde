import type { StateCreator } from 'zustand';
import { BUILT_IN_SCENES, DEFAULT_MASTER_SETTINGS } from '@sounde/shared';
import { sharedAudioEngine } from '@sounde/audio-engine';
import type { StudioState } from './types';

const INITIAL_SCENE = BUILT_IN_SCENES[0];

export type MasterSlice = Pick<
  StudioState,
  | 'master'
  | 'audioReady'
  | 'instrumentMode'
  | 'synthStyle'
  | 'ambienceType'
  | 'ambienceVolume'
  | 'ambienceFollowPreset'
  | 'startAudio'
  | 'updateMaster'
  | 'setAmbienceType'
  | 'setAmbienceVolume'
  | 'setAmbienceFollowPreset'
  | 'setInstrumentMode'
  | 'setSynthStyle'
>;

export const createMasterSlice: StateCreator<StudioState, [], [], MasterSlice> = (set, get) => ({
  master: { ...DEFAULT_MASTER_SETTINGS, ...INITIAL_SCENE.master },
  audioReady: false,
  instrumentMode: 'strings',
  synthStyle: 'bright',
  ambienceType: 'none',
  ambienceVolume: 0.22,
  ambienceFollowPreset: true,

  startAudio: async () => {
    const ready = await sharedAudioEngine.ensureStarted(get().master);
    set({ audioReady: ready });
    if (ready) {
      sharedAudioEngine.syncDrones(get().strings);
    }
  },

  updateMaster: (patch) => {
    const next = { ...get().master, ...patch };
    set({ master: next });
    sharedAudioEngine.applyMasterSettings(next);
    if (patch.referencePitch !== undefined) {
      sharedAudioEngine.syncDrones(get().strings);
    }
  },

  setAmbienceType: (type) => {
    const { ambienceVolume, master } = get();
    sharedAudioEngine.unlockSync(master);
    set({ ambienceType: type });
    sharedAudioEngine.setAmbience(type, ambienceVolume * 0.65);
    if (!get().audioReady) {
      void get().startAudio();
    }
  },

  setAmbienceVolume: (volume) => {
    const { ambienceType } = get();
    set({ ambienceVolume: volume });
    if (ambienceType !== 'none') {
      sharedAudioEngine.setAmbience(ambienceType, volume * 0.65);
    }
  },

  setAmbienceFollowPreset: (follow) => set({ ambienceFollowPreset: follow }),

  setInstrumentMode: (mode) => {
    set({ instrumentMode: mode });
    if (mode === 'guitar') {
      const cur = get().fretboardInstrument;
      get().applyFretboardInstrument(cur === 'bass' ? 'single-coil' : cur);
    }
  },

  setSynthStyle: (style) => set({ synthStyle: style }),
});
