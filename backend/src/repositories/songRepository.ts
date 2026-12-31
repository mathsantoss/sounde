import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RealSongPreset } from '@sounde/shared';

/**
 * Decoupled persistence contract for user-composed & imported MIDI songs.
 * Swap `JsonFileSongRepository` for a `PostgresSongRepository` implementing
 * these 4 methods without touching routes or services.
 */
export interface SongRepository {
  findAll(): Promise<RealSongPreset[]>;
  findById(id: string): Promise<RealSongPreset | null>;
  save(song: RealSongPreset): Promise<RealSongPreset>;
  delete(id: string): Promise<boolean>;
}

/** Atomic JSON-file repository with serialized write queue. */
export class JsonFileSongRepository implements SongRepository {
  private readonly filePath: string;
  private cache: RealSongPreset[] | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string = path.resolve(process.cwd(), 'data')) {
    this.filePath = path.join(dataDir, 'songs.json');
  }

  private async load(): Promise<RealSongPreset[]> {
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

  private enqueuePersist(nextSongs: RealSongPreset[]): Promise<void> {
    const task = async () => {
      await mkdir(path.dirname(this.filePath), { recursive: true });
      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmpPath, JSON.stringify(nextSongs, null, 2), 'utf-8');
      await rename(tmpPath, this.filePath);
      this.cache = nextSongs;
    };
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.catch(() => undefined);
    return next;
  }

  async findAll(): Promise<RealSongPreset[]> {
    return [...(await this.load())];
  }

  async findById(id: string): Promise<RealSongPreset | null> {
    const songs = await this.load();
    return songs.find((s) => s.id === id) ?? null;
  }

  async save(song: RealSongPreset): Promise<RealSongPreset> {
    const songs = [...(await this.load())];
    const idx = songs.findIndex((s) => s.id === song.id);
    if (idx >= 0) songs[idx] = song;
    else songs.unshift(song);
    await this.enqueuePersist(songs);
    return song;
  }

  async delete(id: string): Promise<boolean> {
    const songs = await this.load();
    const filtered = songs.filter((s) => s.id !== id);
    if (filtered.length === songs.length) return false;
    await this.enqueuePersist(filtered);
    return true;
  }
}
