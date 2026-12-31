import { create } from 'zustand';
import {
  AUTO_AUDIO_TRACKS,
  BUILT_IN_SCENES,
  DEFAULT_MASTER_SETTINGS,
  FRETBOARD_INSTRUMENTS,
  REAL_SONGS,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  snapFrequencyToScale,
  suggestedLengthForFrequency,
  suggestedThicknessForFrequency,
  type AutoAudioTrack,
  type FretboardInstrumentId,
  type InstrumentMode,
  type MasterSettings,
  type RealSongPreset,
  type StringConfig,
  type StudioScene,
  type SynthStyle,
} from '@sounde/shared';
import { sharedAudioEngine, type AmbienceType } from '../modules/audio/AudioEngine';
import { AutoPlayerEngine } from '../modules/audio/AutoPlayerEngine';
import { checkApiHealth, createScene, deleteScene, fetchScenes } from '../modules/api/scenesApi';
import { studioEvents } from '../modules/events/studioEvents';

const INITIAL_SCENE = BUILT_IN_SCENES[0];

export type MobileTab = 'stage' | 'strings' | 'audio' | 'inspector' | 'fx';

let autoPlayer: AutoPlayerEngine | null = null;

function getAutoPlayer(get: () => StudioState, set: (partial: Partial<StudioState>) => void) {
  if (!autoPlayer) {
    autoPlayer = new AutoPlayerEngine({
      onStep: (step) => {
        const { strings, registerLastPlucked } = get();
        if (strings.length === 0) return;
        // Find the string whose frequency is closest on a logarithmic scale
        let closest = strings[0];
        let bestDist = Infinity;
        const logTarget = Math.log(Math.max(20, step.frequency));
        for (const s of strings) {
          const dist = Math.abs(Math.log(Math.max(20, s.frequency)) - logTarget);
          if (dist < bestDist) {
            bestDist = dist;
            closest = s;
          }
        }
        studioEvents.emitPluck(closest.id, step.velocity * 0.9, 0.25 + Math.random() * 0.5);
        registerLastPlucked({
          ...closest,
          frequency: step.frequency,
        });
      },
      onProgress: (progress) => {
        // Keep progress lightweight via ref/event if needed, update store only when visible
        if (get().autoPlaying) {
          set({ autoProgress: progress });
        }
      },
    });
  }
  return autoPlayer;
}

interface StudioState {
  strings: StringConfig[];
  selectedId: string | null;
  master: MasterSettings;
  audioReady: boolean;
  apiOnline: boolean;
  apiLatencyMs: number | null;
  scenes: StudioScene[];
  activeSceneId: string;
  activeSceneName: string;
  presetsOpen: boolean;
  lastPluckedInfo: { label: string; frequency: number; note: string; color: string } | null;

  // Responsive navigation
  mobileTab: MobileTab;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;

  // Built-in auto-play audio tracks & creative background ambience
  activeTrackId: string;
  autoPlaying: boolean;
  autoVolume: number;
  autoLoop: boolean;
  autoProgress: number;
  ambienceType: AmbienceType;
  ambienceVolume: number;
  ambienceFollowPreset: boolean;
  instrumentMode: InstrumentMode;
  synthStyle: SynthStyle;
  fretboardOpen: boolean;
  fretboardInstrument: FretboardInstrumentId;

  initStudio: () => Promise<void>;
  startAudio: () => Promise<void>;
  selectString: (id: string | null) => void;
  setMobileTab: (tab: MobileTab) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  addString: (frequency?: number, label?: string) => void;
  addBandPreset: (minHz: number, maxHz: number, bandLabel: string) => void;
  updateString: (id: string, patch: Partial<StringConfig>, autoSnap?: boolean) => void;
  duplicateString: (id: string) => void;
  removeString: (id: string) => void;
  reorderString: (id: string, direction: 'up' | 'down') => void;
  updateMaster: (patch: Partial<MasterSettings>) => void;
  pluckString: (id: string, velocity?: number, position?: number) => void;
  strumAll: (direction?: 'down' | 'up') => void;
  stopAll: () => void;
  playTrack: (track: AutoAudioTrack, syncScene?: boolean) => Promise<void>;
  stopTrack: () => void;
  toggleAutoPlay: () => Promise<void>;
  setAutoVolume: (volume: number) => void;
  setAutoLoop: (loop: boolean) => void;
  setAutoSpeed: (speed: number) => void;
  setAmbienceType: (type: AmbienceType) => void;
  setAmbienceVolume: (volume: number) => void;
  setAmbienceFollowPreset: (follow: boolean) => void;
  setInstrumentMode: (mode: InstrumentMode) => void;
  setSynthStyle: (style: SynthStyle) => void;
  setFretboardOpen: (open: boolean) => void;
  applyFretboardInstrument: (id: FretboardInstrumentId) => void;
  loadRealSong: (song: RealSongPreset, autoPlay?: boolean) => Promise<void>;
  setPresetsOpen: (open: boolean) => void;
  loadScene: (scene: StudioScene) => void;
  resetStudio: () => void;
  resetString: (id: string) => void;
  saveCurrentScene: (name: string, description: string) => Promise<'api' | 'local'>;
  removeSavedScene: (id: string) => Promise<void>;
  importScene: (scene: StudioScene) => void;
  registerLastPlucked: (s: StringConfig) => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  strings: INITIAL_SCENE.strings.map((s) => ({ ...s })),
  selectedId: INITIAL_SCENE.strings[0]?.id ?? null,
  master: { ...DEFAULT_MASTER_SETTINGS, ...INITIAL_SCENE.master },
  audioReady: false,
  apiOnline: false,
  apiLatencyMs: null,
  scenes: BUILT_IN_SCENES,
  activeSceneId: INITIAL_SCENE.id,
  activeSceneName: INITIAL_SCENE.name,
  presetsOpen: false,
  lastPluckedInfo: null,

  mobileTab: 'stage',
  leftPanelOpen: true,
  rightPanelOpen: true,

  activeTrackId: AUTO_AUDIO_TRACKS[0].id,
  autoPlaying: false,
  autoVolume: 0.62,
  autoLoop: true,
  autoProgress: 0,
  ambienceType: 'none',
  ambienceVolume: 0.22,
  ambienceFollowPreset: true,
  instrumentMode: 'strings',
  synthStyle: 'bright',
  fretboardOpen: false,
  fretboardInstrument: 'single-coil',

  initStudio: async () => {
    const [health, scenesResult] = await Promise.all([checkApiHealth(), fetchScenes()]);
    set({ apiOnline: health.online, apiLatencyMs: health.latencyMs, scenes: scenesResult.data });
  },

  startAudio: async () => {
    const ready = await sharedAudioEngine.ensureStarted(get().master);
    set({ audioReady: ready });
    if (ready) {
      sharedAudioEngine.syncDrones(get().strings);
    }
  },

  selectString: (id) => set({ selectedId: id }),
  setMobileTab: (tab) => set({ mobileTab: tab }),
  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),

  addString: (rawFrequency, customLabel) => {
    const { strings, master } = get();
    if (strings.length >= 24) return;
    const baseFreq = rawFrequency ?? 220 * Math.pow(1.1892, strings.length % 12);
    const freq = snapFrequencyToScale(baseFreq, master.snapScale);
    const note = frequencyToNoteInfo(freq);
    const id = `str-${crypto.randomUUID().slice(0, 6)}`;
    const newStr: StringConfig = {
      id,
      label: customLabel ?? `Corda ${note.label}`,
      frequency: Number(freq.toFixed(freq < 100 ? 1 : 0)),
      lengthRatio: suggestedLengthForFrequency(freq),
      thickness: suggestedThicknessForFrequency(freq),
      waveform: freq > 1800 ? 'sine' : 'karplus',
      colorMode: 'spectrum',
      customColor: frequencyToNeonHex(freq),
      glowIntensity: 1.35,
      volume: freq > 4000 ? 0.35 : 0.72,
      pan: 0,
      decay: freq > 2000 ? 1.8 : 3.2,
      damping: 0.28,
      harmonics: 0.68,
      sustain: false,
      muted: false,
      solo: false,
    };
    const nextStrings = [...strings, newStr];
    set({ strings: nextStrings, selectedId: id });
    sharedAudioEngine.syncDrones(nextStrings);
    void get().startAudio().then(() => {
      studioEvents.emitPluck(id, 0.78, 0.5);
    });
  },

  addBandPreset: (minHz, maxHz, bandLabel) => {
    const midFreq = Math.sqrt(minHz * maxHz);
    get().addString(midFreq, `${bandLabel} ${Math.round(midFreq)}Hz`);
  },

  updateString: (id, patch, autoSnap = false) => {
    const { strings, master } = get();
    const nextStrings = strings.map((s) => {
      if (s.id !== id) return s;
      const merged: StringConfig = { ...s, ...patch };

      // Real physics coupling (Mersenne's Law): f ∝ 1 / (length * thickness)
      if (
        master.physicsCoupling &&
        patch.frequency === undefined &&
        (patch.lengthRatio !== undefined || patch.thickness !== undefined)
      ) {
        const lengthScale = s.lengthRatio / Math.max(0.25, merged.lengthRatio);
        const thicknessScale = Math.sqrt(s.thickness / Math.max(1, merged.thickness));
        const rawFreq = s.frequency * lengthScale * thicknessScale;
        const clamped = Math.min(20000, Math.max(20, rawFreq));
        merged.frequency = autoSnap
          ? snapFrequencyToScale(clamped, master.snapScale)
          : Number(clamped.toFixed(clamped < 100 ? 1 : 0));
        if (merged.colorMode === 'spectrum') {
          merged.customColor = frequencyToNeonHex(merged.frequency);
        }
      }

      if (patch.frequency !== undefined) {
        merged.frequency = autoSnap
          ? snapFrequencyToScale(patch.frequency, master.snapScale)
          : patch.frequency;
        if (merged.colorMode === 'spectrum') {
          merged.customColor = frequencyToNeonHex(merged.frequency);
        }
      }
      return merged;
    });
    set({ strings: nextStrings });
    sharedAudioEngine.syncDrones(nextStrings);
  },

  duplicateString: (id) => {
    const { strings } = get();
    if (strings.length >= 24) return;
    const source = strings.find((s) => s.id === id);
    if (!source) return;
    const idx = strings.findIndex((s) => s.id === id);
    const nextId = `str-${crypto.randomUUID().slice(0, 6)}`;
    const copy: StringConfig = {
      ...source,
      id: nextId,
      label: `${source.label} *`.slice(0, 40),
      frequency: Math.min(20000, Number((source.frequency * 1.122).toFixed(1))),
    };
    const nextStrings = [...strings.slice(0, idx + 1), copy, ...strings.slice(idx + 1)];
    set({ strings: nextStrings, selectedId: nextId });
    sharedAudioEngine.syncDrones(nextStrings);
  },

  removeString: (id) => {
    const { strings, selectedId } = get();
    if (strings.length <= 1) return;
    const nextStrings = strings.filter((s) => s.id !== id);
    const nextSelected = selectedId === id ? nextStrings[0]?.id ?? null : selectedId;
    set({ strings: nextStrings, selectedId: nextSelected });
    sharedAudioEngine.syncDrones(nextStrings);
  },

  reorderString: (id, direction) => {
    const { strings } = get();
    const idx = strings.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const target = direction === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= strings.length) return;
    const next = [...strings];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    set({ strings: next });
  },

  updateMaster: (patch) => {
    const next = { ...get().master, ...patch };
    set({ master: next });
    sharedAudioEngine.applyMasterSettings(next);
    if (patch.referencePitch !== undefined) {
      sharedAudioEngine.syncDrones(get().strings);
    }
    if (patch.autoPlaySpeed !== undefined && autoPlayer) {
      autoPlayer.setSpeed(patch.autoPlaySpeed);
    }
  },

  pluckString: (id, velocity = 0.85, position = 0.5) => {
    const { strings, master } = get();
    const target = strings.find((s) => s.id === id);
    if (!target) return;
    const anySolo = strings.some((s) => s.solo);
    if (target.muted || (anySolo && !target.solo)) return;

    sharedAudioEngine.unlockSync(master);
    const { instrumentMode, synthStyle } = get();
    if (instrumentMode === 'strings') {
      sharedAudioEngine.pluck(target, velocity, master);
    } else {
      sharedAudioEngine.playInstrumentNote(instrumentMode, synthStyle, {
        stringId: target.id,
        frequency: target.frequency,
        velocity,
        duration: target.decay,
        volume: target.volume,
        pan: target.pan,
        damping: target.damping,
      });
    }
    if (!get().audioReady) {
      void get().startAudio();
    }
    studioEvents.emitPluck(id, velocity, position);
    get().registerLastPlucked(target);
  },

  strumAll: (direction = 'down') => {
    const { strings } = get();
    const order = direction === 'down' ? strings : [...strings].reverse();
    void get().startAudio().then(() => {
      order.forEach((s, idx) => {
        window.setTimeout(() => {
          get().pluckString(s.id, 0.78, 0.35 + (idx % 5) * 0.08);
        }, idx * 75);
      });
    });
  },

  stopAll: () => {
    getAutoPlayer(get, set).stop();
    sharedAudioEngine.stopAmbience();
    sharedAudioEngine.stopAllDrones();
    const nextStrings = get().strings.map((s) => ({ ...s, sustain: false }));
    set({ strings: nextStrings, autoPlaying: false, autoProgress: 0, ambienceType: 'none' });
  },

  playTrack: async (track, syncScene = false) => {
    if (syncScene && track.recommendedSceneId) {
      const matched = get().scenes.find((s) => s.id === track.recommendedSceneId);
      if (matched) {
        get().loadScene(matched);
      }
    }
    if (track.recommendedMaster) {
      get().updateMaster({
        ...track.recommendedMaster,
        referencePitch: track.referencePitch,
      });
    } else {
      get().updateMaster({ referencePitch: track.referencePitch });
    }
    await get().startAudio();
    const { autoVolume, autoLoop, master, ambienceFollowPreset, ambienceVolume } = get();
    set({ activeTrackId: track.id, autoPlaying: true });
    if (ambienceFollowPreset) {
      const nextAmbience: AmbienceType = track.ambience ?? 'none';
      set({ ambienceType: nextAmbience });
      sharedAudioEngine.setAmbience(nextAmbience, ambienceVolume * 0.65);
    }
    getAutoPlayer(get, set).start(track, {
      volume: autoVolume,
      speed: master.autoPlaySpeed,
      loop: autoLoop,
    });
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
    // Automatically load realistic guitar tuning & timbre when switching to Guitar
    if (mode === 'guitar') {
      get().applyFretboardInstrument(get().fretboardInstrument === 'bass' ? 'single-coil' : get().fretboardInstrument);
    }
  },
  setSynthStyle: (style) => set({ synthStyle: style }),
  setFretboardOpen: (open) => set({ fretboardOpen: open }),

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

  stopTrack: () => {
    getAutoPlayer(get, set).stop();
    set({ autoPlaying: false, autoProgress: 0 });
  },

  toggleAutoPlay: async () => {
    const { autoPlaying, activeTrackId } = get();
    if (autoPlaying) {
      get().stopTrack();
      return;
    }
    const track =
      AUTO_AUDIO_TRACKS.find((t) => t.id === activeTrackId) ??
      REAL_SONGS.find((t) => t.id === activeTrackId) ??
      AUTO_AUDIO_TRACKS[0];
    await get().playTrack(track, false);
  },

  setAutoVolume: (volume) => {
    set({ autoVolume: volume });
    autoPlayer?.setVolume(volume);
  },

  setAutoLoop: (loop) => {
    set({ autoLoop: loop });
    autoPlayer?.setLoop(loop);
  },

  setAutoSpeed: (speed) => {
    get().updateMaster({ autoPlaySpeed: speed });
  },

  setPresetsOpen: (open) => set({ presetsOpen: open }),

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

  resetString: (id) => {
    const { strings } = get();
    const target = strings.find((s) => s.id === id);
    if (!target) return;
    const builtInMatch = BUILT_IN_SCENES.flatMap((sc) => sc.strings).find((s) => s.id === id);
    if (builtInMatch) {
      get().updateString(id, { ...builtInMatch });
    } else {
      get().updateString(id, {
        lengthRatio: suggestedLengthForFrequency(target.frequency),
        thickness: suggestedThicknessForFrequency(target.frequency),
        glowIntensity: 1.35,
        volume: 0.72,
        pan: 0,
        decay: 3.2,
        damping: 0.28,
        harmonics: 0.68,
        sustain: false,
        muted: false,
        solo: false,
        colorMode: 'spectrum',
        customColor: frequencyToNeonHex(target.frequency),
      });
    }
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

  registerLastPlucked: (s) => {
    const note = frequencyToNoteInfo(s.frequency);
    const color = s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
    set({
      lastPluckedInfo: {
        label: s.label,
        frequency: s.frequency,
        note: note.label,
        color,
      },
    });
  },
}));
