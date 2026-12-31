import { Hono } from 'hono';
import {
  CreateScenePayloadSchema,
  UpdateScenePayloadSchema,
} from '@sounde/shared';
import { SceneService, SceneServiceError } from '../services/sceneService.js';

export function createScenesRouter(service: SceneService): Hono {
  const router = new Hono();

  router.get('/', async (c) => {
    const scenes = await service.listScenes();
    return c.json({ scenes });
  });

  router.get('/:id', async (c) => {
    try {
      const scene = await service.getSceneById(c.req.param('id'));
      return c.json({ scene });
    } catch (err) {
      if (err instanceof SceneServiceError) {
        return c.json({ error: err.message }, err.statusCode);
      }
      throw err;
    }
  });

  router.post('/', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateScenePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: 'Payload inválido.', details: parsed.error.flatten() },
        400,
      );
    }
    const scene = await service.createScene(parsed.data);
    return c.json({ scene }, 201);
  });

  router.patch('/:id', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateScenePayloadSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        { error: 'Payload inválido.', details: parsed.error.flatten() },
        400,
      );
    }
    try {
      const scene = await service.updateScene(c.req.param('id'), parsed.data);
      return c.json({ scene });
    } catch (err) {
      if (err instanceof SceneServiceError) {
        return c.json({ error: err.message }, err.statusCode);
      }
      throw err;
    }
  });

  router.delete('/:id', async (c) => {
    try {
      await service.deleteScene(c.req.param('id'));
      return c.json({ deleted: true });
    } catch (err) {
      if (err instanceof SceneServiceError) {
        return c.json({ error: err.message }, err.statusCode);
      }
      throw err;
    }
  });

  return router;
}
