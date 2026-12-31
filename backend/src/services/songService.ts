import { randomUUID } from 'node:crypto';
import { REAL_SONGS, type RealSongPreset } from '@sounde/shared';
import type { SongRepository } from '../repositories/songRepository.js';

export class SongService {
  constructor(private readonly repository: SongRepository) {}

  async listSongs(): Promise<RealSongPreset[]> {
    const custom = await this.repository.findAll();
    return [...custom, ...REAL_SONGS];
  }

  async saveSong(song: RealSongPreset): Promise<RealSongPreset> {
    const normalized: RealSongPreset = {
      ...song,
      id: song.id && song.id.trim() ? song.id.trim() : `song-${randomUUID().slice(0, 8)}`,
      name: song.name.trim().slice(0, 80) || 'Nova Composição',
      bpm: Math.max(40, Math.min(220, Math.round(song.bpm || 100))),
      loopBeats: Math.max(4, Math.min(256, Math.round(song.loopBeats || 16))),
    };
    return this.repository.save(normalized);
  }

  async deleteSong(id: string): Promise<boolean> {
    if (REAL_SONGS.some((s) => s.id === id)) {
      return false;
    }
    return this.repository.delete(id);
  }
}
