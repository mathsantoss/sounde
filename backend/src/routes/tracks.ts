import { Hono } from 'hono';
import { AUTO_AUDIO_TRACKS, REAL_SONGS } from '@sounde/shared';

export function createTracksRouter() {
  return new Hono()
    .get('/', (c) => {
      return c.json({
        ambientTracks: AUTO_AUDIO_TRACKS,
        realSongs: REAL_SONGS,
      });
    })
    .get('/ambient', (c) => {
      return c.json({ tracks: AUTO_AUDIO_TRACKS });
    })
    .get('/songs', (c) => {
      return c.json({ songs: REAL_SONGS });
    });
}
