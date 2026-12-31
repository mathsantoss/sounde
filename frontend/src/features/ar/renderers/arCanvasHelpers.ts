import { DRUM_PADS } from '@sounde/shared';
import {
  mapLandmarkToView,
  type ArDrumsEngine,
  type ObjectCoverTransform,
  type TrackingHandSnapshot,
} from '@sounde/ar-engine';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function drawHorizontalVuMeter(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  freqData: Uint8Array<ArrayBuffer>,
): void {
  const bars = 8;
  const barW = 48;
  const barH = 5;
  const gap = 3;
  const x = viewW - barW - 14;
  const y0 = 14;
  const step = Math.max(1, Math.floor(freqData.length / bars));

  ctx.save();
  for (let i = 0; i < bars; i++) {
    const val = freqData.length > 0 ? freqData[i * step] / 255 : 0;
    const y = y0 + (bars - 1 - i) * (barH + gap);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(x, y, barW, barH);
    const activeW = Math.max(val > 0.04 ? 4 : 0, val * barW);
    ctx.fillStyle = i >= 6 ? '#ffbe0b' : i >= 3 ? '#00e5ff' : '#c84bff';
    ctx.fillRect(x, y, activeW, barH);
  }
  ctx.restore();
}

export function drawArOscilloscope(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeData: Float32Array<ArrayBuffer>,
): void {
  if (timeData.length === 0) return;
  const baseY = h - 28;
  const step = 4;
  const slice = w / (timeData.length - 1);
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < timeData.length; i += step) {
    const x = i * slice;
    const y = baseY + timeData[i] * 38;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#c84bff';
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  ctx.restore();
}

export function drawArString(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  noteLabel: string,
  energy: number,
  phase: number,
  thickness: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  const amp = energy * 18 * Math.sin(phase);

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(midX + nx * amp, midY + ny * amp, x2, y2);
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness * 2.6 + energy * 4;
  ctx.globalAlpha = 0.25 + energy * 0.2;
  trace();
  ctx.stroke();

  ctx.lineWidth = thickness;
  ctx.globalAlpha = 0.92;
  trace();
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, thickness * 0.36);
  ctx.globalAlpha = 0.95;
  trace();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x1 - nx * 8, y1 - ny * 8);
  ctx.lineTo(x1 + nx * 8, y1 + ny * 8);
  ctx.moveTo(x2 - nx * 8, y2 - ny * 8);
  ctx.lineTo(x2 + nx * 8, y2 + ny * 8);
  ctx.stroke();

  ctx.font = '700 13px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(noteLabel, midX + nx * (amp + 14), midY + ny * (amp + 14));
  ctx.restore();
}

export function drawMinimalHandDots(
  ctx: CanvasRenderingContext2D,
  hands: TrackingHandSnapshot[],
  tf: ObjectCoverTransform,
): void {
  for (const hand of hands) {
    const lm = hand.landmarks;
    ctx.save();
    for (let i = 0; i < lm.length; i++) {
      const pt = mapLandmarkToView(lm[i], tf, true);
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isTip ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.62)';
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawHandSkeletonAndCursor(
  ctx: CanvasRenderingContext2D,
  hands: TrackingHandSnapshot[],
  tf: ObjectCoverTransform,
  showSkeleton: boolean,
): void {
  if (showSkeleton) {
    for (const hand of hands) {
      const lm = hand.landmarks;
      ctx.save();
      ctx.strokeStyle = '#ff2a2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = mapLandmarkToView(lm[a], tf, true);
        const pb = mapLandmarkToView(lm[b], tf, true);
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();
      for (let i = 0; i < lm.length; i++) {
        const pt = mapLandmarkToView(lm[i], tf, true);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, i === 4 || i === 8 ? 5 : 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#4dff4d';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  for (let hi = 0; hi < hands.length; hi++) {
    const pt = mapLandmarkToView(hands[hi].indexTip, tf, true);
    ctx.save();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = hi === 0 ? 'rgba(0, 229, 255, 0.16)' : 'rgba(255, 77, 240, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = hi === 0 ? '#00e5ff' : '#ff4df0';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }
}

export function drawDrumPadsAndSticks(
  ctx: CanvasRenderingContext2D,
  engine: ArDrumsEngine,
  hands: TrackingHandSnapshot[],
  tf: ObjectCoverTransform,
  stickExtension: number,
): void {
  for (const pad of DRUM_PADS) {
    const muted = engine.isPadMuted(pad.id);
    const e = engine.getPadEnergy(pad.id);
    const cx = tf.offsetX + pad.x * tf.drawW;
    const cy = tf.offsetY + pad.y * tf.drawH;
    const r = pad.radius * Math.min(tf.drawW, tf.drawH) * (1 + e * 0.16);

    ctx.save();
    ctx.globalAlpha = muted ? 0.28 : 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = `${pad.color}${e > 0.1 ? '44' : '18'}`;
    ctx.fill();
    ctx.lineWidth = 2.5 + e * 3;
    ctx.strokeStyle = pad.color;
    ctx.stroke();
    ctx.font = '700 12px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(muted ? `${pad.shortLabel} (M)` : pad.shortLabel, cx, cy);
    ctx.restore();
  }

  for (let hi = 0; hi < hands.length; hi++) {
    const hand = hands[hi];
    const wrist = mapLandmarkToView(hand.landmarks[0], tf, true);
    const idxTip = mapLandmarkToView(hand.indexTip, tf, true);
    const endX = idxTip.x + (idxTip.x - wrist.x) * stickExtension;
    const endY = idxTip.y + (idxTip.y - wrist.y) * stickExtension;
    const stickColor = hi === 0 ? '#00e5ff' : '#ff2b6b';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = stickColor;
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(wrist.x, wrist.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.moveTo(wrist.x, wrist.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.fillStyle = stickColor;
    ctx.beginPath();
    ctx.arc(endX, endY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(endX, endY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawNoteFlash(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  flash: { label: string; sub: string; color: string; life: number },
): void {
  ctx.save();
  ctx.globalAlpha = Math.min(1, flash.life * 1.4);
  ctx.textAlign = 'center';
  ctx.font = '700 38px "Space Grotesk", sans-serif';
  ctx.fillStyle = flash.color;
  ctx.fillText(flash.label, w * 0.5, h - 76);
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(flash.sub, w * 0.5, h - 52);
  ctx.restore();
}

/**
 * Draws luminous Bezier energy lines connecting detected fingertips (4, 8, 12, 16, 20)
 * down to the bottom neon ribbon waveform so the user directly sees how hand
 * height, spread, and tilt deform the sound.
 */
export function drawHandToWaveConnections(
  ctx: CanvasRenderingContext2D,
  hands: TrackingHandSnapshot[],
  tf: ObjectCoverTransform,
  waveCenterY: number,
  colorHex: string,
  energy = 0.5,
): void {
  if (hands.length === 0) return;
  const tips = [4, 8, 12, 16, 20];
  const clampedEnergy = Math.max(0.15, Math.min(1, energy));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = colorHex;

  for (const hand of hands) {
    const isLeft = hand.handedness === 'Left';
    for (let ti = 0; ti < tips.length; ti++) {
      const lm = hand.landmarks[tips[ti]];
      if (!lm) continue;
      const pt = mapLandmarkToView(lm, tf, true);
      if (pt.y > waveCenterY - 10) continue;

      const spread = (ti - 2) * 32;
      const targetX = tf.offsetX + tf.drawW * (isLeft ? 0.28 : 0.72) + spread;
      const ctrlY = (pt.y + waveCenterY) * 0.55;

      ctx.globalAlpha = 0.14 + clampedEnergy * 0.16;
      ctx.lineWidth = 2.6 + clampedEnergy * 1.4;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.bezierCurveTo(pt.x, ctrlY, targetX, ctrlY, targetX, waveCenterY);
      ctx.stroke();

      ctx.globalAlpha = 0.38 + clampedEnergy * 0.35;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.bezierCurveTo(pt.x, ctrlY, targetX, ctrlY, targetX, waveCenterY);
      ctx.stroke();
    }
  }
  ctx.restore();
}
