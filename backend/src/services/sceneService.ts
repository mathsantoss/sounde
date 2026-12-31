import { randomUUID } from 'node:crypto';
import {
  BUILT_IN_SCENES,
  type CreateScenePayload,
  type StudioScene,
  type UpdateScenePayload,
} from '@sounde/shared';
import type { SceneRepository } from '../repositories/sceneRepository.js';

export class SceneServiceError extends Error {
  constructor(
    public readonly statusCode: 400 | 403 | 404,
    message: string,
  ) {
    super(message);
    this.name = 'SceneServiceError';
  }
}

export class SceneService {
  constructor(private readonly repository: SceneRepository) {}

  async listScenes(): Promise<StudioScene[]> {
    const customScenes = await this.repository.findAll();
    return [...BUILT_IN_SCENES, ...customScenes];
  }

  async getSceneById(id: string): Promise<StudioScene> {
    const builtIn = BUILT_IN_SCENES.find((s) => s.id === id);
    if (builtIn) return builtIn;

    const custom = await this.repository.findById(id);
    if (!custom) {
      throw new SceneServiceError(404, `Cena "${id}" não encontrada.`);
    }
    return custom;
  }

  async createScene(payload: CreateScenePayload): Promise<StudioScene> {
    const now = new Date().toISOString();
    const scene: StudioScene = {
      ...payload,
      id: `custom-${randomUUID().slice(0, 8)}`,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
    };
    return this.repository.save(scene);
  }

  async updateScene(id: string, payload: UpdateScenePayload): Promise<StudioScene> {
    if (BUILT_IN_SCENES.some((s) => s.id === id)) {
      throw new SceneServiceError(403, 'Cenas nativas não podem ser modificadas. Crie uma cópia.');
    }
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new SceneServiceError(404, `Cena "${id}" não encontrada.`);
    }
    const updated: StudioScene = {
      ...existing,
      ...payload,
      id: existing.id,
      builtIn: false,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    return this.repository.save(updated);
  }

  async deleteScene(id: string): Promise<void> {
    if (BUILT_IN_SCENES.some((s) => s.id === id)) {
      throw new SceneServiceError(403, 'Cenas nativas não podem ser excluídas.');
    }
    const removed = await this.repository.delete(id);
    if (!removed) {
      throw new SceneServiceError(404, `Cena "${id}" não encontrada.`);
    }
  }
}
