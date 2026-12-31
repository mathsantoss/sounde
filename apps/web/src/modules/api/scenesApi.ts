import {
  BUILT_IN_SCENES,
  StudioSceneSchema,
  type CreateScenePayload,
  type StudioScene,
} from '@sounde/shared';

const LOCAL_STORAGE_KEY = 'sounde_custom_scenes_v1';

function readLocalScenes(): StudioScene[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => StudioSceneSchema.safeParse(item))
      .filter((r): r is { success: true; data: StudioScene } => r.success)
      .map((r) => r.data);
  } catch {
    return [];
  }
}

function writeLocalScenes(scenes: StudioScene[]): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(scenes));
  } catch {
    // ignore storage quota errors
  }
}

export interface ApiResult<T> {
  data: T;
  source: 'api' | 'local';
}

export interface HealthStatus {
  online: boolean;
  latencyMs: number | null;
}

export async function checkApiHealth(): Promise<HealthStatus> {
  const start = performance.now();
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(1800) });
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    return { online: res.ok, latencyMs: res.ok ? latencyMs : null };
  } catch {
    return { online: false, latencyMs: null };
  }
}

export async function fetchScenes(): Promise<ApiResult<StudioScene[]>> {
  try {
    const res = await fetch('/api/scenes', { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error('API unavailable');
    const json = (await res.json()) as { scenes: StudioScene[] };
    return { data: json.scenes, source: 'api' };
  } catch {
    return { data: [...BUILT_IN_SCENES, ...readLocalScenes()], source: 'local' };
  }
}

export async function createScene(payload: CreateScenePayload): Promise<ApiResult<StudioScene>> {
  try {
    const res = await fetch('/api/scenes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error('Failed to create scene');
    const json = (await res.json()) as { scene: StudioScene };
    return { data: json.scene, source: 'api' };
  } catch {
    const now = new Date().toISOString();
    const localScene: StudioScene = {
      ...payload,
      id: `local-${crypto.randomUUID().slice(0, 8)}`,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
    };
    const next = [localScene, ...readLocalScenes()];
    writeLocalScenes(next);
    return { data: localScene, source: 'local' };
  }
}

export async function deleteScene(id: string): Promise<'api' | 'local'> {
  if (!id.startsWith('local-')) {
    try {
      const res = await fetch(`/api/scenes/${id}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) return 'api';
    } catch {
      // fall through to local cleanup
    }
  }
  const filtered = readLocalScenes().filter((s) => s.id !== id);
  writeLocalScenes(filtered);
  return 'local';
}
