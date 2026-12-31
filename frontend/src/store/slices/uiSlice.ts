import type { StateCreator } from 'zustand';
import type { StudioState } from './types';

export type UiSlice = Pick<
  StudioState,
  | 'mobileTab'
  | 'leftPanelOpen'
  | 'rightPanelOpen'
  | 'presetsOpen'
  | 'fretboardOpen'
  | 'setMobileTab'
  | 'toggleLeftPanel'
  | 'toggleRightPanel'
  | 'setPresetsOpen'
  | 'setFretboardOpen'
>;

export const createUiSlice: StateCreator<StudioState, [], [], UiSlice> = (set) => ({
  mobileTab: 'stage',
  leftPanelOpen: true,
  rightPanelOpen: true,
  presetsOpen: false,
  fretboardOpen: false,

  setMobileTab: (tab) => set({ mobileTab: tab }),
  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  setPresetsOpen: (open) => set({ presetsOpen: open }),
  setFretboardOpen: (open) => set({ fretboardOpen: open }),
});
