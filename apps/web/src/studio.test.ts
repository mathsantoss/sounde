import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentsIntersect, velocityCurve } from './modules/renderer/geometry.ts';
import {
  DwellTimer,
  PinchStateMachine,
  getPinchMidpoint,
} from './modules/tracking/pinchStateMachine.ts';
import {
  computeObjectCoverTransform,
  mapLandmarkToView,
} from './modules/tracking/arGeometry.ts';
import { OneEuroFilter } from './modules/tracking/oneEuroFilter.ts';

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

  // Closes below 0.04
  assert.equal(sm.update(0.035, 1000).justPinched, true);
  // Stays pinching at 0.05 (inside hysteresis band)
  assert.equal(sm.update(0.05, 1050).pinching, true);
  // Releases above 0.06
  assert.equal(sm.update(0.07, 1100).justReleased, true);
  // Blocked by 250ms cooldown at 1200ms
  assert.equal(sm.update(0.02, 1200).pinching, false);
  // Allowed after cooldown expires at 1400ms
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
