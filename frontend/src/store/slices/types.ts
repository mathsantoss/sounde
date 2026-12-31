import type {
  AutoAudioTrack,
  FretboardInstrumentId,
  InstrumentMode,
  MasterSettings,
  RealSongPreset,
  StringConfig,
  StudioScene,
  SynthStyle,
} from '@sounde/shared';
import type { AmbienceType } from '@sounde/audio-engine';

export type MobileTab = 'stage' | 'strings' | 'audio' | 'inspector' | 'fx';

export interface StudioState {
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

  mobileTab: MobileTab;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;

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
  seekAutoPlay: (progress: number) => void;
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
