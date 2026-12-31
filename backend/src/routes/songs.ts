import { Hono } from 'hono';
import type { RealSongPreset } from '@sounde/shared';
import type { SongService } from '../services/songService.js';

export function createSongsRouter(songService: SongService) {
  return new Hono()
    .get('/', async (c) => {
      const songs = await songService.listSongs();
      return c.json({ songs, count: songs.length });
    })
    .post('/', async (c) => {
      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: 'JSON inválido.', code: 400 }, 400);
      }
      if (!body || typeof body !== 'object') {
        return c.json({ error: 'Payload de música inválido.', code: 400 }, 400);
      }
      const candidate = body as Partial<RealSongPreset>;
      if (typeof candidate.name !== 'string' || !Array.isArray(candidate.steps)) {
        return c.json({ error: 'Campos obrigatórios: name e steps.', code: 400 }, 400);
      }
      const saved = await songService.saveSong(candidate as RealSongPreset);
      return c.json({ song: saved }, 201);
    })
    .delete('/:id', async (c) => {
      const removed = await songService.deleteSong(c.req.param('id'));
      if (!removed) {
        return c.json({ error: 'Música não encontrada ou nativa.', code: 404 }, 404);
      }
      return c.json({ deleted: true });
    });
}
