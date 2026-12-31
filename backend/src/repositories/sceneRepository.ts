import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { StudioScene } from '@sounde/shared';

/** Decoupled persistence contract so storage can be swapped (JSON -> Postgres/Redis/SQLite). */
export interface SceneRepository {
  findAll(): Promise<StudioScene[]>;
  findById(id: string): Promise<StudioScene | null>;
  save(scene: StudioScene): Promise<StudioScene>;
  delete(id: string): Promise<boolean>;
}

/**
 * Atomic JSON-file repository with serialized write queue so concurrent
 * mutations never interleave or corrupt `scenes.json`.
 */
export class JsonFileSceneRepository implements SceneRepository {
  private readonly filePath: string;
  private cache: StudioScene[] | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string = path.resolve(process.cwd(), 'data')) {
    this.filePath = path.join(dataDir, 'scenes.json');
  }

  private async load(): Promise<StudioScene[]> {
    if (this.cache) return this.cache;
    try {
      const raw = await readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      this.cache = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.cache = [];
    }
    return this.cache;
  }

  private enqueuePersist(nextScenes: StudioScene[]): Promise<void> {
    const task = async () => {
      await mkdir(path.dirname(this.filePath), { recursive: true });
      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmpPath, JSON.stringify(nextScenes, null, 2), 'utf-8');
      await rename(tmpPath, this.filePath);
      this.cache = nextScenes;
    };
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.catch(() => undefined);
    return next;
  }

  async findAll(): Promise<StudioScene[]> {
    return [...(await this.load())];
  }

  async findById(id: string): Promise<StudioScene | null> {
    const scenes = await this.load();
    return scenes.find((s) => s.id === id) ?? null;
  }

  async save(scene: StudioScene): Promise<StudioScene> {
    const scenes = [...(await this.load())];
    const index = scenes.findIndex((s) => s.id === scene.id);
    if (index >= 0) {
      scenes[index] = scene;
    } else {
      scenes.unshift(scene);
    }
    await this.enqueuePersist(scenes);
    return scene;
  }

  async delete(id: string): Promise<boolean> {
    const scenes = await this.load();
    const filtered = scenes.filter((s) => s.id !== id);
    if (filtered.length === scenes.length) return false;
    await this.enqueuePersist(filtered);
    return true;
  }
}
