import type { StateCreator } from 'zustand';
import { AUTO_AUDIO_TRACKS, REAL_SONGS } from '@sounde/shared';
import {
  AutoPlayerEngine,
  sharedAudioEngine,
  type AmbienceType,
} from '@sounde/audio-engine';
import { studioEvents } from '@/modules/events/studioEvents';
import type { StudioState } from './types';

let autoPlayer: AutoPlayerEngine | null = null;

function getAutoPlayer(get: () => StudioState, set: (partial: Partial<StudioState>) => void) {
  if (!autoPlayer) {
    autoPlayer = new AutoPlayerEngine({
      onStep: (step) => {
        const { strings, registerLastPlucked } = get();
        if (strings.length === 0) return;
        // Exact match first (<1 Hz), else closest string in logarithmic pitch space
        const exact = strings.find((s) => Math.abs(s.frequency - step.frequency) < 1);
        const target =
          exact ??
          strings.reduce((best, s) => {
            const dBest = Math.abs(Math.log2(Math.max(20, best.frequency) / Math.max(20, step.frequency)));
            const dCurr = Math.abs(Math.log2(Math.max(20, s.frequency) / Math.max(20, step.frequency)));
            return dCurr < dBest ? s : best;
          }, strings[0]);
        studioEvents.emitPluck(target.id, step.velocity * 0.9, 0.25 + Math.random() * 0.5);
        registerLastPlucked({ ...target, frequency: step.frequency });
      },
      onProgress: (progress) => {
        if (get().autoPlaying) {
          set({ autoProgress: progress });
        }
      },
    });
  }
  return autoPlayer;
}

export type AutoPlayerSlice = Pick<
  StudioState,
  | 'activeTrackId'
  | 'autoPlaying'
  | 'autoVolume'
  | 'autoLoop'
  | 'autoProgress'
  | 'playTrack'
  | 'stopTrack'
  | 'stopAll'
  | 'toggleAutoPlay'
  | 'setAutoVolume'
  | 'setAutoLoop'
  | 'setAutoSpeed'
  | 'seekAutoPlay'
>;

export const createAutoPlayerSlice: StateCreator<StudioState, [], [], AutoPlayerSlice> = (set, get) => ({
  activeTrackId: AUTO_AUDIO_TRACKS[0].id,
  autoPlaying: false,
  autoVolume: 0.62,
  autoLoop: true,
  autoProgress: 0,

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
      if (matched) get().loadScene(matched);
    }
    if (track.recommendedMaster) {
      get().updateMaster({ ...track.recommendedMaster, referencePitch: track.referencePitch });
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
    autoPlayer?.setSpeed(speed);
  },

  seekAutoPlay: (progress) => {
    const clamped = Math.max(0, Math.min(1, progress));
    set({ autoProgress: clamped });
    autoPlayer?.seek(clamped);
  },
});
