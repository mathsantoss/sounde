import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSceneFromHash } from './modules/share/sceneUrl.ts';

test('parseSceneFromHash returns null for empty or invalid hashes', () => {
  assert.equal(parseSceneFromHash(''), null);
  assert.equal(parseSceneFromHash('#invalid=123'), null);
  assert.equal(parseSceneFromHash('#scene=not-valid-base64'), null);
});
