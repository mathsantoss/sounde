import type { RealSongPreset } from '@sounde/shared';

const CUSTOM_SONGS_KEY = 'sounde.customSongs.v1';

/**
 * Shared localStorage persistence helper for user-created Composer songs and
 * imported MIDI presets. Kept separate from ComposerPage so Vite preserves
 * lazy code-splitting for the Piano Roll chunk.
 */
export function loadCustomSongs(): RealSongPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SONGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomSong(song: RealSongPreset): void {
  const existing = loadCustomSongs().filter((s) => s.id !== song.id);
  const next = [song, ...existing].slice(0, 20);
  try {
    localStorage.setItem(CUSTOM_SONGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}
