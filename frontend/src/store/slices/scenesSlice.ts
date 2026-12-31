import type { StateCreator } from 'zustand';
import {
  AUTO_AUDIO_TRACKS,
  BUILT_IN_SCENES,
  DEFAULT_MASTER_SETTINGS,
} from '@sounde/shared';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { checkApiHealth, createScene, deleteScene, fetchScenes } from '@/lib/api';
import type { StudioState } from './types';

const INITIAL_SCENE = BUILT_IN_SCENES[0];

export type ScenesSlice = Pick<
  StudioState,
  | 'apiOnline'
  | 'apiLatencyMs'
  | 'scenes'
  | 'activeSceneId'
  | 'activeSceneName'
  | 'initStudio'
  | 'loadScene'
  | 'resetStudio'
  | 'saveCurrentScene'
  | 'removeSavedScene'
  | 'importScene'
>;

export const createScenesSlice: StateCreator<StudioState, [], [], ScenesSlice> = (set, get) => ({
  apiOnline: false,
  apiLatencyMs: null,
  scenes: BUILT_IN_SCENES,
  activeSceneId: INITIAL_SCENE.id,
  activeSceneName: INITIAL_SCENE.name,

  initStudio: async () => {
    const [health, scenesResult] = await Promise.all([checkApiHealth(), fetchScenes()]);
    set({ apiOnline: health.online, apiLatencyMs: health.latencyMs, scenes: scenesResult.data });
  },

  loadScene: (scene) => {
    sharedAudioEngine.stopAllDrones();
    const nextStrings = scene.strings.map((s) => ({ ...s }));
    const nextMaster = { ...DEFAULT_MASTER_SETTINGS, ...scene.master };
    set({
      strings: nextStrings,
      selectedId: nextStrings[0]?.id ?? null,
      master: nextMaster,
      activeSceneId: scene.id,
      activeSceneName: scene.name,
      presetsOpen: false,
    });
    sharedAudioEngine.applyMasterSettings(nextMaster);
    sharedAudioEngine.syncDrones(nextStrings);
  },

  resetStudio: () => {
    get().stopAll();
    const defaultScene = BUILT_IN_SCENES[0];
    const nextStrings = defaultScene.strings.map((s) => ({ ...s }));
    const nextMaster = { ...DEFAULT_MASTER_SETTINGS };
    set({
      strings: nextStrings,
      selectedId: nextStrings[0]?.id ?? null,
      master: nextMaster,
      activeSceneId: defaultScene.id,
      activeSceneName: defaultScene.name,
      activeTrackId: AUTO_AUDIO_TRACKS[0].id,
      autoPlaying: false,
      autoVolume: 0.62,
      autoLoop: true,
      autoProgress: 0,
      lastPluckedInfo: null,
    });
    sharedAudioEngine.applyMasterSettings(nextMaster);
    sharedAudioEngine.syncDrones(nextStrings);
  },

  saveCurrentScene: async (name, description) => {
    const { strings, master, scenes } = get();
    const result = await createScene({
      name: name.trim() || 'Nova Cena Neon',
      description: description.trim(),
      category: 'custom',
      strings,
      master,
    });
    set({
      scenes: [
        ...scenes.filter((s) => s.builtIn),
        result.data,
        ...scenes.filter((s) => !s.builtIn && s.id !== result.data.id),
      ],
      activeSceneId: result.data.id,
      activeSceneName: result.data.name,
      apiOnline: result.source === 'api',
    });
    return result.source;
  },

  removeSavedScene: async (id) => {
    const source = await deleteScene(id);
    set((state) => ({
      scenes: state.scenes.filter((s) => s.id !== id),
      apiOnline: source === 'api' ? true : state.apiOnline,
    }));
  },

  importScene: (scene) => {
    get().loadScene(scene);
  },
});
