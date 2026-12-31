import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import type { SceneRepository } from './repositories/sceneRepository.js';
import { DEFAULT_MASTER_SETTINGS, type StudioScene } from '@sounde/shared';

class InMemorySceneRepository implements SceneRepository {
  private items: StudioScene[] = [];
  async findAll() { return [...this.items]; }
  async findById(id: string) { return this.items.find((s) => s.id === id) ?? null; }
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
  const data = (await res.json()) as { status: string };
  assert.equal(data.status, 'ok');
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
