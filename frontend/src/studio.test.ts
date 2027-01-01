import test from 'node:test';
import assert from 'node:assert/strict';
import { diffChordFrequencies } from '@sounde/audio-engine';
import { degreeColorCss } from './features/ar/renderers/depthWaveform.ts';
import { ChordLooper } from './features/ar/utils/chordLooper.ts';
import { parseSceneFromHash } from './modules/share/sceneUrl.ts';
import { PRISM_PRESETS, parseChordProgression, parseChordSymbol } from './features/prism/chordParser.ts';
import { buildVoiceLineLayout } from './features/prism/voiceLineLayout.ts';

test('parseSceneFromHash returns null for empty or invalid hashes', () => {
  assert.equal(parseSceneFromHash(''), null);
  assert.equal(parseSceneFromHash('#invalid=123'), null);
  assert.equal(parseSceneFromHash('#scene=not-valid-base64'), null);
});

test('degreeColorCss returns valid neon rgba colors clamped to scale degrees', () => {
  assert.equal(degreeColorCss(0, 1), 'rgba(0, 229, 255, 1)');
  assert.equal(degreeColorCss(3, 0.5), 'rgba(255, 190, 11, 0.5)');
  assert.equal(degreeColorCss(99, 1), 'rgba(77, 124, 255, 1)');
});

test('diffChordFrequencies preserves common tones across chord changes', () => {
  const fMajor = [174.61, 220.0, 261.63];
  const dMinor = [146.83, 174.61, 220.0];
  const diff = diffChordFrequencies(fMajor, dMinor);
  assert.deepEqual(diff.keep, [174.61, 220.0]);
  assert.deepEqual(diff.add, [146.83]);
  assert.deepEqual(diff.remove, [261.63]);
});

test('ChordLooper records timed progression and wraps cleanly on playback', () => {
  const looper = new ChordLooper();
  looper.startRecording(1000);
  looper.recordStep(
    {
      degreeIndex: 3,
      quality: 'major',
      chordStyle: 'triad',
      octaveDown: false,
      frequencies: [174.61, 220, 261.63],
      bassFrequency: 87.3,
      chordParts: { base: 'F', ext: '', roman: 'IV', full: 'F' },
      volume: 0.8,
      filterCutoff: 4200,
    },
    1200,
  );
  looper.recordStep(
    {
      degreeIndex: 5,
      quality: 'major',
      chordStyle: 'triad',
      octaveDown: false,
      frequencies: [220, 261.63, 329.63],
      bassFrequency: 110,
      chordParts: { base: 'Am', ext: '', roman: 'VI', full: 'Am' },
      volume: 0.8,
      filterCutoff: 4200,
    },
    2200,
  );
  const rec = looper.stopRecording(3200);
  assert.ok(rec);
  assert.equal(rec.steps.length, 2);
  assert.equal(looper.getStepAt(0)?.chordParts.full, 'F');
  assert.equal(looper.getStepAt(1100)?.chordParts.full, 'Am');
  assert.equal(looper.getStepAt(rec.durationMs + 50)?.chordParts.full, 'F');
});

test('PrismSynth chordParser handles rich extensions and slash chords', () => {
  const bbm9 = parseChordSymbol('Bbm9');
  assert.ok(bbm9);
  assert.equal(bbm9.root, 'B');
  assert.equal(bbm9.accidental, '♭');
  assert.equal(bbm9.suffix, 'm9');
  assert.ok(bbm9.midis.length >= 4);

  const slash = parseChordSymbol('G/B');
  assert.ok(slash);
  assert.equal(slash.bassLabel, 'B');

  const bloom = PRISM_PRESETS.find((p) => p.id === 'bloom')!;
  const dune = PRISM_PRESETS.find((p) => p.id === 'dune')!;
  assert.ok(dune, 'Expected Dune preset');
  const prog = parseChordProgression(bloom.progression);
  assert.equal(prog.length, 6);
  const duneProg = parseChordProgression(dune.progression);
  assert.equal(duneProg.length, 7);
  const lay = buildVoiceLineLayout(prog, 4, true);
  assert.equal(lay.totalBeats, 24);
  assert.ok(lay.voices.length >= 4);
  assert.ok(lay.chords[0].frequencies.length >= 4);
});
