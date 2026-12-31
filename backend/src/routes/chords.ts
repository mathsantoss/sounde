import { Hono } from 'hono';
import { BASS_CHORD_ROOTS, OPEN_CHORDS } from '@sounde/shared';

export function createChordsRouter() {
  return new Hono().get('/', (c) => {
    return c.json({
      openChords: OPEN_CHORDS,
      bassChordRoots: BASS_CHORD_ROOTS,
    });
  });
}
