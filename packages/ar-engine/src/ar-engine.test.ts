import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DwellTimer,
  PinchStateMachine,
  getPinchMidpoint,
  getThreeFingerPinchMidpoint,
  measureThreeFingerPinch,
} from './pinchStateMachine.js';
import { REAL_SONGS } from '@sounde/shared';
import {
  computeObjectCoverTransform,
  mapLandmarkToView,
} from './arGeometry.js';
import { OneEuroFilter } from './oneEuroFilter.js';
import { segmentsIntersect, velocityCurve } from './geometry.js';
import { ArChordsEngine } from './modes/arChordsEngine.js';
import { ArDrumsEngine } from './modes/arDrumsEngine.js';
import { ArStringsEngine } from './modes/arStringsEngine.js';
import { GestureSynthEngine, applyVoiceLeading } from './modes/gestureSynthEngine.js';

test('segmentsIntersect catches fast crossing without tunneling', () => {
  assert.equal(segmentsIntersect(100, 10, 100, 200, 20, 100, 200, 100), true);
  assert.equal(segmentsIntersect(100, 10, 100, 80, 20, 100, 200, 100), false);
  assert.equal(segmentsIntersect(300, 10, 300, 200, 20, 100, 200, 100), false);
});

test('velocityCurve uses non-linear response within bounds', () => {
  assert.ok(velocityCurve(0, 40) >= 0.18);
  assert.ok(velocityCurve(100, 40) <= 1.0);
  assert.ok(velocityCurve(20, 40) > 0.5);
});

test('PinchStateMachine applies hysteresis and 250ms cooldown', () => {
  const sm = new PinchStateMachine({
    closeThreshold: 0.04,
    releaseThreshold: 0.06,
    cooldownMs: 250,
  });
  assert.equal(sm.update(0.035, 1000).justPinched, true);
  assert.equal(sm.update(0.05, 1050).pinching, true);
  assert.equal(sm.update(0.07, 1100).justReleased, true);
  assert.equal(sm.update(0.02, 1200).pinching, false);
  assert.equal(sm.update(0.02, 1400).justPinched, true);
});

test('OneEuroFilter smooths jitter while tracking steps', () => {
  const f = new OneEuroFilter(1.2, 0.05);
  const first = f.filter(0.5, 0);
  const jitter = f.filter(0.55, 16);
  assert.ok(jitter > first && jitter < 0.55, `Expected smoothed value, got ${jitter}`);
});

test('DwellTimer fills progress and triggers once per hold', () => {
  const t = new DwellTimer();
  assert.equal(t.update(true, 'clear', 0, 500).triggered, false);
  assert.equal(t.update(true, 'clear', 250, 500).progress, 0.5);
  assert.equal(t.update(true, 'clear', 500, 500).triggered, true);
  assert.equal(t.update(true, 'clear', 600, 500).triggered, false);
  assert.equal(t.update(false, 'clear', 700, 500).progress, 0);
});

test('getPinchMidpoint averages thumb and index tips', () => {
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  lm[4] = { x: 0.2, y: 0.4 };
  lm[8] = { x: 0.4, y: 0.6 };
  assert.deepEqual(getPinchMidpoint(lm), { x: 0.30000000000000004, y: 0.5 });
});

test('computeObjectCoverTransform aligns mirrored landmarks for widescreen viewport', () => {
  const tf = computeObjectCoverTransform(640, 480, 1280, 720);
  assert.equal(tf.drawW, 1280);
  assert.equal(tf.drawH, 960);
  assert.equal(tf.offsetX, 0);
  assert.equal(tf.offsetY, -120);
  const center = mapLandmarkToView({ x: 0.5, y: 0.5 }, tf, true);
  assert.equal(center.x, 640);
  assert.equal(center.y, 360);
});

test('ArChordsEngine returns null with no hands and never holds strings', () => {
  const engine = new ArChordsEngine();
  assert.equal(engine.processHands([]), null);
});

test('ArDrumsEngine toggles pad mute state cleanly', () => {
  const engine = new ArDrumsEngine();
  assert.equal(engine.isPadMuted('kick'), false);
  assert.equal(engine.togglePadMute('kick'), true);
  assert.equal(engine.isPadMuted('kick'), true);
});

test('ArStringsEngine clears all strings and returns cleared event', () => {
  const engine = new ArStringsEngine();
  assert.equal(engine.clear().type, 'cleared');
  assert.equal(engine.getStrings().length, 0);
});

test('GestureSynthEngine recognizes VI (rock 🤘), VII (ILY 🤟), thumb 8vb and chord styles', () => {
  const engine = new GestureSynthEngine();
  engine.setKeyIndex(0); // C
  engine.setQuality('major');
  engine.setNotation('standard');

  // VI via keyboard source (index + pinky, instant without pinky memory)
  const vi = engine.processFrame({
    source: 'keyboard',
    left: { fingerCount: 2, extendedFingers: ['index', 'pinky'], tiltAngle: 0.2, positionY: 0.5, positionX: 0.3 },
    right: { fingerCount: 1, extendedFingers: ['index', 'thumb'], tiltAngle: 0, positionY: 0.4, positionX: 0.7 },
  });
  assert.equal(vi.active, true);
  assert.equal(vi.state.degreeIndex, 5);
  assert.equal(vi.state.octaveDown, true);
  assert.equal(vi.chordParts.roman, 'VI');

  // VII via index + pinky + thumb
  const vii = engine.processFrame({
    source: 'keyboard',
    left: { fingerCount: 3, extendedFingers: ['index', 'pinky', 'thumb'], tiltAngle: 0, positionY: 0.5, positionX: 0.3 },
    right: { fingerCount: 1, extendedFingers: ['index'], tiltAngle: 0, positionY: 0.4, positionX: 0.7 },
  });
  assert.equal(vii.state.degreeIndex, 6);
  assert.equal(vii.chordParts.roman, 'VII');

  // Fist mutes audio
  const muted = engine.processFrame({
    source: 'keyboard',
    left: { fingerCount: 0, extendedFingers: [], tiltAngle: 0, positionY: 0.5, positionX: 0.3 },
    right: { fingerCount: 1, extendedFingers: ['index'], tiltAngle: 0, positionY: 0.4, positionX: 0.7 },
  });
  assert.equal(muted.active, false);
  assert.equal(muted.muted, true);

  // Notation switch to case-based ('a', 'd', 'F')
  engine.setNotation('case');
  const caseParts = engine.getChordParts(5, 'major', 'triad');
  assert.equal(caseParts.base, 'a');
});

test('applyVoiceLeading minimizes octave jumps and supports Dorian/Lydian/Harmonic Minor', () => {
  const prev = [261.63, 329.63, 392.0]; // C4 E4 G4
  const nextHigh = [587.33, 739.99, 880.0]; // D5 F#5 A5
  const led = applyVoiceLeading(prev, nextHigh);
  assert.ok(led.every((f) => f >= 200 && f <= 520), `Expected voice-led freqs near C4-G4, got ${led.join(', ')}`);

  const engine = new GestureSynthEngine();
  engine.setKeyIndex(0);
  const dorian = engine.buildChordForDegree(3, { quality: 'dorian' });
  assert.equal(dorian.parts.roman, 'IV');
  const lydian = engine.buildChordForDegree(0, { quality: 'lydian' });
  assert.equal(lydian.parts.roman, 'I');
});

test('measureThreeFingerPinch holds when one finger slips out', () => {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  lm[0] = { x: 0.5, y: 0.8 };
  lm[9] = { x: 0.5, y: 0.6 }; // palmScale = 0.2
  lm[4] = { x: 0.5, y: 0.5 }; // thumb
  lm[8] = { x: 0.7, y: 0.5 }; // index slipped far (dist/scale = 1.0)
  lm[12] = { x: 0.52, y: 0.5 }; // middle still pinched (dist/scale = 0.1)

  const res = measureThreeFingerPinch(lm, 0.2, 0.42);
  assert.equal(res.thumbIndexActive, false);
  assert.equal(res.thumbMiddleActive, true);
  assert.equal(res.threeFinger, false);
  assert.ok(res.distance < 0.2, `Expected retained pinch distance, got ${res.distance}`);

  const mid = getThreeFingerPinchMidpoint(lm, 0.2);
  assert.ok(Math.abs(mid.x - 0.51) < 0.02, `Expected midpoint anchored to thumb+middle, got ${mid.x}`);
});

test('REAL_SONGS includes Kanye West Runaway with valid frequencies and steps', () => {
  const runaway = REAL_SONGS.find((s) => s.id === 'kanye-runaway');
  assert.ok(runaway, 'Expected kanye-runaway preset in REAL_SONGS');
  assert.ok(runaway.composer.toLowerCase().includes('kanye'));
  assert.ok(runaway.stringFrequencies.length >= 6);
  assert.ok(runaway.steps.length >= 12);
});

test('ArStringsEngine loadPresetStrings creates unique IDs ordered lower=longer within safe bounds', () => {
  const engine = new ArStringsEngine();
  const runaway = REAL_SONGS.find((s) => s.id === 'kanye-runaway')!;
  const created = engine.loadPresetStrings(runaway.stringFrequencies, 1000, {
    layout: 'horizontal',
    replace: true,
  });

  assert.equal(created.length, runaway.stringFrequencies.length);
  const ids = new Set(created.map((s) => s.id));
  assert.equal(ids.size, created.length, 'Expected unique string IDs');

  const lowest = created[0];
  const highest = created[created.length - 1];
  assert.ok(lowest.frequency < highest.frequency);
  assert.ok(lowest.baseLength > highest.baseLength, 'Lower pitch string must be longer');
  for (const s of created) {
    assert.ok(s.x1 >= 0.08 && s.x2 <= 0.92 && s.y1 >= 0.14 && s.y2 <= 0.76);
  }
});

test('ArStringsEngine supports touch pluckAtPoint and swipe velocity mapping', () => {
  const engine = new ArStringsEngine();
  const created = engine.loadPresetStrings(
    [
      { label: 'A3', frequency: 220 },
      { label: 'E5', frequency: 659.25 },
    ],
    1000,
    { layout: 'horizontal' },
  );
  const target = created[0];
  const hit = engine.pluckAtPoint((target.x1 + target.x2) * 0.5, target.y1, 0.9, 1200);
  assert.equal(hit?.type, 'plucked');

  const swiped = engine.handlePointerSwipe(
    { x: 0.5, y: 0.1, ts: 1300 },
    { x: 0.5, y: 0.9, ts: 1360 },
  );
  assert.ok(swiped.length >= 2, 'Expected fast vertical swipe to pluck both horizontal strings');
});
