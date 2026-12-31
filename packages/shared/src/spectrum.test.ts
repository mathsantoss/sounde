import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFrequency,
  frequencyToLogNorm,
  logNormToFrequency,
  frequencyToNoteInfo,
  frequencyToNeonHex,
  snapFrequencyToScale,
} from './spectrum.js';
import { BUILT_IN_SCENES } from './presets.js';
import { StudioSceneSchema } from './schemas.js';

test('logarithmic frequency mapping round-trips accurately', () => {
  for (const freq of [20, 55, 110, 440, 1000, 4200, 16000, 20000]) {
    const norm = frequencyToLogNorm(freq);
    const back = logNormToFrequency(norm);
    assert.ok(Math.abs(back - freq) < 0.05, `Expected ${back} to be close to ${freq}`);
  }
});

test('clampFrequency restricts to audible range 20..20000 Hz', () => {
  assert.equal(clampFrequency(5), 20);
  assert.equal(clampFrequency(40000), 20000);
  assert.equal(clampFrequency(440), 440);
});

test('frequencyToNoteInfo identifies concert A4 accurately', () => {
  const note = frequencyToNoteInfo(440);
  assert.equal(note.label, 'A4');
  assert.equal(note.midi, 69);
  assert.equal(note.cents, 0);
});

test('frequencyToNeonHex returns valid 6-digit hex colors', () => {
  for (const freq of [20, 120, 500, 2000, 12000]) {
    const hex = frequencyToNeonHex(freq);
    assert.match(hex, /^#[0-9a-f]{6}$/i);
  }
});

test('snapFrequencyToScale snaps to harmonic series', () => {
  assert.equal(snapFrequencyToScale(108, 'harmonic'), 110);
  assert.equal(snapFrequencyToScale(223, 'harmonic'), 220);
});

test('all built-in scenes pass Zod schema validation', () => {
  for (const scene of BUILT_IN_SCENES) {
    const parsed = StudioSceneSchema.safeParse(scene);
    assert.equal(parsed.success, true, `Preset ${scene.id} failed validation`);
  }
});
