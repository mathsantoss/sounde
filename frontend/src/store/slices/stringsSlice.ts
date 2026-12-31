import type { StateCreator } from 'zustand';
import {
  BUILT_IN_SCENES,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  snapFrequencyToScale,
  suggestedLengthForFrequency,
  suggestedThicknessForFrequency,
  type StringConfig,
} from '@sounde/shared';
import { sharedAudioEngine } from '@sounde/audio-engine';
import { studioEvents } from '@/modules/events/studioEvents';
import type { StudioState } from './types';

const INITIAL_SCENE = BUILT_IN_SCENES[0];

export type StringsSlice = Pick<
  StudioState,
  | 'strings'
  | 'selectedId'
  | 'lastPluckedInfo'
  | 'selectString'
  | 'addString'
  | 'addBandPreset'
  | 'updateString'
  | 'duplicateString'
  | 'removeString'
  | 'reorderString'
  | 'pluckString'
  | 'strumAll'
  | 'resetString'
  | 'registerLastPlucked'
>;

export const createStringsSlice: StateCreator<StudioState, [], [], StringsSlice> = (set, get) => ({
  strings: INITIAL_SCENE.strings.map((s) => ({ ...s })),
  selectedId: INITIAL_SCENE.strings[0]?.id ?? null,
  lastPluckedInfo: null,

  selectString: (id) => set({ selectedId: id }),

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
    if (patch.sustain === true) {
      sharedAudioEngine.unlockSync(master);
      void get().startAudio().then(() => {
        sharedAudioEngine.syncDrones(get().strings);
      });
    } else {
      sharedAudioEngine.syncDrones(nextStrings);
    }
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

  pluckString: (id, velocity = 0.85, position = 0.5) => {
    const { strings, master, instrumentMode, synthStyle } = get();
    const target = strings.find((s) => s.id === id);
    if (!target) return;
    const anySolo = strings.some((s) => s.solo);
    if (target.muted || (anySolo && !target.solo)) return;

    sharedAudioEngine.unlockSync(master);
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
});
