import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import { errorHandler } from './middleware/errorHandler.js';
import { JsonFileSceneRepository, type SceneRepository } from './repositories/sceneRepository.js';
import { JsonFileSongRepository, type SongRepository } from './repositories/songRepository.js';
import { createArPresetsRouter } from './routes/arPresets.js';
import { createChordsRouter } from './routes/chords.js';
import { createInstrumentsRouter } from './routes/instruments.js';
import { createScenesRouter } from './routes/scenes.js';
import { createSongsRouter } from './routes/songs.js';
import { createSpectrumRouter } from './routes/spectrum.js';
import { createTracksRouter } from './routes/tracks.js';
import { SceneService } from './services/sceneService.js';
import { SongService } from './services/songService.js';

function resolveCorsOrigins(): string | string[] {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw || raw === '*') return '*';
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function createApp(
  repository: SceneRepository = new JsonFileSceneRepository(),
  songRepository: SongRepository = new JsonFileSongRepository(),
) {
  const sceneService = new SceneService(repository);
  const songService = new SongService(songRepository);

  const app = new Hono();

  app.use('/api/*', requestId());
  app.use('/api/*', secureHeaders());
  app.use(
    '/api/*',
    cors({
      origin: resolveCorsOrigins(),
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 512 * 1024,
      onError: (c) => c.json({ error: 'Payload excede o limite de 512 KB.', code: 413 }, 413),
    }),
  );
  if (process.env.NODE_ENV !== 'test') {
    app.use('/api/*', logger());
  }

  app.onError(errorHandler);

  return app
    .get('/api/health', (c) => {
      return c.json({
        status: 'ok',
        service: 'sounde-backend',
        version: '2.0.0',
        timestamp: new Date().toISOString(),
      });
    })
    .route('/api/scenes', createScenesRouter(sceneService))
    .route('/api/songs', createSongsRouter(songService))
    .route('/api/spectrum', createSpectrumRouter())
    .route('/api/instruments', createInstrumentsRouter())
    .route('/api/chords', createChordsRouter())
    .route('/api/tracks', createTracksRouter())
    .route('/api/ar/presets', createArPresetsRouter());
}

export type AppType = ReturnType<typeof createApp>;
