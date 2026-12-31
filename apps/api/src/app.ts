import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { JsonFileSceneRepository, type SceneRepository } from './repositories/sceneRepository.js';
import { SceneService } from './services/sceneService.js';
import { createScenesRouter } from './routes/scenes.js';
import { createSpectrumRouter } from './routes/spectrum.js';

export function createApp(repository: SceneRepository = new JsonFileSceneRepository()): Hono {
  const app = new Hono();
  const sceneService = new SceneService(repository);

  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    }),
  );

  app.get('/api/health', (c) => {
    return c.json({
      status: 'ok',
      service: 'sounde-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.route('/api/scenes', createScenesRouter(sceneService));
  app.route('/api/spectrum', createSpectrumRouter());

  app.onError((err, c) => {
    console.error('[API Error]', err);
    return c.json({ error: 'Erro interno do servidor.' }, 500);
  });

  return app;
}
