import {
  DEFAULT_MASTER_SETTINGS,
  MasterSettingsSchema,
  StringConfigSchema,
  type MasterSettings,
  type StringConfig,
} from '@sounde/shared';
import { z } from 'zod';

const SharedPayloadSchema = z.object({
  n: z.string().max(80).optional(),
  s: z.array(StringConfigSchema).min(1).max(24),
  m: MasterSettingsSchema.partial(),
});

export interface SharedSceneData {
  name: string;
  strings: StringConfig[];
  master: MasterSettings;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Encodes the active studio scene into a shareable `#scene=...` URL hash. */
export function buildShareUrl(name: string, strings: StringConfig[], master: MasterSettings): string {
  const payload = JSON.stringify({ n: name, s: strings, m: master });
  const encoded = toBase64Url(payload);
  const url = new URL(window.location.href);
  url.hash = `scene=${encoded}`;
  return url.toString();
}

/** Reads and validates a shared scene from a URL hash (returns null if absent/invalid). */
export function parseSceneFromHash(hash: string): SharedSceneData | null {
  if (!hash || !hash.includes('scene=')) return null;
  const match = hash.match(/scene=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    const raw = JSON.parse(fromBase64Url(match[1]));
    const parsed = SharedPayloadSchema.safeParse(raw);
    if (!parsed.success) return null;
    return {
      name: parsed.data.n || 'Cena Compartilhada',
      strings: parsed.data.s,
      master: { ...DEFAULT_MASTER_SETTINGS, ...parsed.data.m },
    };
  } catch {
    return null;
  }
}
