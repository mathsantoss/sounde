import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import type { SceneRepository } from './repositories/sceneRepository.js';
import { DEFAULT_MASTER_SETTINGS, type StudioScene } from '@sounde/shared';

class InMemorySceneRepository implements SceneRepository {
  private items: StudioScene[] = [];
  async findAll() {
    return [...this.items];
  }
  async findById(id: string) {
    return this.items.find((s) => s.id === id) ?? null;
  }
  async save(scene: StudioScene) {
    const idx = this.items.findIndex((s) => s.id === scene.id);
    if (idx >= 0) this.items[idx] = scene;
    else this.items.unshift(scene);
    return scene;
  }
  async delete(id: string) {
    const before = this.items.length;
    this.items = this.items.filter((s) => s.id !== id);
    return this.items.length !== before;
  }
}

test('GET /api/health returns ok', async () => {
  const app = createApp(new InMemorySceneRepository());
  const res = await app.request('/api/health');
  assert.equal(res.status, 200);
  const data = (await res.json()) as { status: string; service: string };
  assert.equal(data.status, 'ok');
  assert.equal(data.service, 'sounde-backend');
});

test('POST, GET, DELETE custom scene round-trip', async () => {
  const app = createApp(new InMemorySceneRepository());
  const createRes = await app.request('/api/scenes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Neon Set',
      description: 'Unit test scene',
      category: 'custom',
      master: DEFAULT_MASTER_SETTINGS,
      strings: [
        {
          id: 't1',
          label: 'A4',
          frequency: 440,
          lengthRatio: 0.7,
          thickness: 2.5,
          waveform: 'karplus',
          colorMode: 'spectrum',
          customColor: '#00e5ff',
          glowIntensity: 1.2,
          volume: 0.7,
          pan: 0,
          decay: 2.5,
          damping: 0.3,
          harmonics: 0.7,
          sustain: false,
          muted: false,
          solo: false,
        },
      ],
    }),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()) as { scene: StudioScene };
  assert.equal(created.scene.name, 'Test Neon Set');

  const delRes = await app.request(`/api/scenes/${created.scene.id}`, {
    method: 'DELETE',
  });
  assert.equal(delRes.status, 200);
});

test('POST /api/scenes rejects invalid payload with 400', async () => {
  const app = createApp(new InMemorySceneRepository());
  const res = await app.request('/api/scenes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '' }),
  });
  assert.equal(res.status, 400);
});

test('GET /api/spectrum/harmonics generates overtone series', async () => {
  const app = createApp(new InMemorySceneRepository());
  const res = await app.request('/api/spectrum/harmonics?fundamental=110&count=4');
  assert.equal(res.status, 200);
  const data = (await res.json()) as { series: Array<{ frequency: number }> };
  assert.deepEqual(
    data.series.map((s) => s.frequency),
    [110, 220, 330, 440],
  );
});

test('GET /api/instruments returns fretboard and stage catalogs', async () => {
  const app = createApp(new InMemorySceneRepository());
  const res = await app.request('/api/instruments');
  assert.equal(res.status, 200);
  const data = (await res.json()) as { fretboardInstruments: unknown[] };
  assert.ok(data.fretboardInstruments.length >= 4);

  const missing = await app.request('/api/instruments/nao-existe');
  assert.equal(missing.status, 404);
});

test('GET /api/chords and /api/tracks return domain catalogs', async () => {
  const app = createApp(new InMemorySceneRepository());
  const chordsRes = await app.request('/api/chords');
  assert.equal(chordsRes.status, 200);
  const chords = (await chordsRes.json()) as { openChords: unknown[] };
  assert.ok(chords.openChords.length >= 8);

  const tracksRes = await app.request('/api/tracks');
  assert.equal(tracksRes.status, 200);
  const tracks = (await tracksRes.json()) as { ambientTracks: unknown[]; realSongs: unknown[] };
  assert.ok(tracks.ambientTracks.length > 0);
  assert.ok(tracks.realSongs.length > 0);
});

test('GET /api/ar/presets separates cordas, acordes and bateria modes', async () => {
  const app = createApp(new InMemorySceneRepository());
  const res = await app.request('/api/ar/presets');
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    modes: Array<{ id: string; createsStrings: boolean; leftHandMenu: unknown[]; rightHandMenu: unknown[] }>;
  };
  assert.equal(data.modes.length, 3);
  const chords = data.modes.find((m) => m.id === 'acordes');
  assert.equal(chords?.createsStrings, false);
  assert.ok((chords?.leftHandMenu.length ?? 0) > 0);
  assert.ok((chords?.rightHandMenu.length ?? 0) > 0);
});

test('POST, GET, DELETE /api/songs round-trip', async () => {
  const memSongs = new Map<string, any>();
  const app = createApp(new InMemorySceneRepository(), {
    async findAll() { return Array.from(memSongs.values()); },
    async findById(id) { return memSongs.get(id) ?? null; },
    async save(song) { memSongs.set(song.id, song); return song; },
    async delete(id) { return memSongs.delete(id); },
  });

  const postRes = await app.request('/api/songs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'test-song-1',
      name: 'Teste Chopin',
      composer: 'Você',
      bpm: 72,
      loopBeats: 16,
      steps: [{ beat: 0, frequency: 261.63, velocity: 0.7, duration: 1, waveform: 'sine', pan: 0 }],
    }),
  });
  assert.equal(postRes.status, 201);

  const listRes = await app.request('/api/songs');
  assert.equal(listRes.status, 200);
  const list = (await listRes.json()) as { songs: Array<{ id: string }> };
  assert.ok(list.songs.some((s) => s.id === 'test-song-1'));

  const delRes = await app.request('/api/songs/test-song-1', { method: 'DELETE' });
  assert.equal(delRes.status, 200);
});
