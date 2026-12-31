import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScaleTable,
  clampFrequency,
  frequencyToLogNorm,
  logNormToFrequency,
  frequencyToNoteInfo,
  frequencyToNeonHex,
  snapFrequencyToScale,
} from './spectrum.js';
import { BUILT_IN_SCENES } from './presets.js';
import { StudioSceneSchema } from './schemas.js';
import { DRUM_PADS, SYNTH_STYLE_OPTIONS } from './instruments.js';
import { REAL_SONGS } from './realSongs.js';
import {
  FRETBOARD_INSTRUMENTS,
  OPEN_CHORDS,
  fretFrequency,
} from './fretboard.js';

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

test('buildScaleTable produces 24 Hirajoshi (C, D, Eb, G, Ab) frequencies', () => {
  const table = buildScaleTable('hirajoshi', 36, 24);
  assert.equal(table.length, 24);
  const firstFiveNotes = table.slice(0, 5).map((f) => frequencyToNoteInfo(f).noteName);
  assert.deepEqual(firstFiveNotes, ['C', 'D', 'D#', 'G', 'G#']);
  for (let i = 1; i < table.length; i++) {
    assert.ok(table[i] >= table[i - 1], 'Scale table should be monotonically non-decreasing');
  }
});

test('all built-in scenes pass Zod schema validation', () => {
  for (const scene of BUILT_IN_SCENES) {
    const parsed = StudioSceneSchema.safeParse(scene);
    assert.equal(parsed.success, true, `Preset ${scene.id} failed validation`);
  }
});

test('all real songs have valid frequencies, steps, and BPM', () => {
  assert.ok(REAL_SONGS.length >= 6);
  for (const song of REAL_SONGS) {
    assert.ok(song.bpm > 0);
    assert.ok(song.stringFrequencies.length >= 4);
    for (const s of song.stringFrequencies) {
      assert.ok(s.frequency >= 20 && s.frequency <= 20000);
    }
    for (const step of song.steps) {
      assert.ok(step.frequency >= 20 && step.frequency <= 20000);
      assert.ok(step.beat >= 0 && step.beat < song.loopBeats);
    }
  }
  assert.equal(DRUM_PADS.length, 6);
  assert.equal(SYNTH_STYLE_OPTIONS.length, 5);
});

test('fretboard tunings and fretFrequency match real equal temperament', () => {
  assert.equal(FRETBOARD_INSTRUMENTS.length, 5);
  assert.equal(OPEN_CHORDS.length, 10);
  assert.ok(Math.abs(fretFrequency(110, 12) - 220) < 0.01);
  assert.ok(Math.abs(fretFrequency(82.41, 12) - 164.82) < 0.01);
  const bass = FRETBOARD_INSTRUMENTS.find((i) => i.id === 'bass');
  assert.equal(bass?.strings.length, 4);
  assert.equal(bass?.strings[0].label, 'E1');
});
