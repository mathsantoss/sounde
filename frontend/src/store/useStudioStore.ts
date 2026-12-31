import { create } from 'zustand';
import { createAutoPlayerSlice } from './slices/autoPlayerSlice';
import { createFretboardSlice } from './slices/fretboardSlice';
import { createMasterSlice } from './slices/masterSlice';
import { createScenesSlice } from './slices/scenesSlice';
import { createStringsSlice } from './slices/stringsSlice';
import type { MobileTab, StudioState } from './slices/types';
import { createUiSlice } from './slices/uiSlice';

export type { MobileTab, StudioState };

export const useStudioStore = create<StudioState>()((...a) => ({
  ...createUiSlice(...a),
  ...createStringsSlice(...a),
  ...createMasterSlice(...a),
  ...createFretboardSlice(...a),
  ...createScenesSlice(...a),
  ...createAutoPlayerSlice(...a),
}));
