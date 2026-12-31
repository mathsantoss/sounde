/**
 * 3-channel depth-receding waveform inspired by gesture-synth-weld & reference videos:
 * - Color = scale degree (I–VII neon spectrum with smooth RGB lerp)
 * - Lines = chord note count (3 triad / 4 seventh / 5 ninth receding into horizon)
 * - Width & brightness = audio RMS + right-hand tilt (filter sweep ±25%)
 */

export const DEGREE_RGB: Array<[number, number, number]> = [
  [0, 229, 255],   // I   - cyan
  [255, 77, 166],  // II  - pink
  [184, 77, 255],  // III - purple
  [255, 190, 11],  // IV  - amber/yellow
  [0, 245, 155],   // V   - neon green
  [255, 59, 92],   // VI  - crimson/red
  [77, 124, 255],  // VII - electric blue
];

export interface DepthWaveformParams {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  timeData: Float32Array<ArrayBuffer>;
  handsPresent: boolean;
  muted: boolean;
  degreeIndex: number;
  lineCount: number;
  rightTilt: number;
  lerpColor: { r: number; g: number; b: number };
}

export function drawDepthWaveform({
  ctx,
  w,
  h,
  timeData,
  handsPresent,
  muted,
  degreeIndex,
  lineCount,
  rightTilt,
  lerpColor,
}: DepthWaveformParams): void {
  if (timeData.length === 0) return;

  let sumSq = 0;
  for (let i = 0; i < timeData.length; i++) sumSq += timeData[i] * timeData[i];
  const rms = Math.sqrt(sumSq / timeData.length);

  if (!handsPresent && rms < 0.004) return;

  const isSilent = muted || rms < 0.004;
  const target = DEGREE_RGB[Math.min(6, Math.max(0, degreeIndex))];
  lerpColor.r += (target[0] - lerpColor.r) * 0.14;
  lerpColor.g += (target[1] - lerpColor.g) * 0.14;
  lerpColor.b += (target[2] - lerpColor.b) * 0.14;

  const brightness = 1 + 0.25 * Math.max(-1, Math.min(1, rightTilt));
  const R = Math.max(0, Math.min(255, Math.round(lerpColor.r * brightness)));
  const G = Math.max(0, Math.min(255, Math.round(lerpColor.g * brightness)));
  const B = Math.max(0, Math.min(255, Math.round(lerpColor.b * brightness)));

  const baseY = h - 42;
  const horizonY = h - 108;
  const ampH = 56;
  const cx = w * 0.5;
  const count = isSilent ? 1 : Math.max(1, Math.min(5, lineCount));
  const baseWidth = isSilent ? 1.6 : 1.4 + rms * 10;
  const alphaBase = isSilent ? 0.32 : Math.min(1, 0.35 + rms * 1.15);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const step = 3;

  for (let k = 0; k < count; k++) {
    const t = 1 - Math.pow(0.55, k);
    const yCenter = baseY + (horizonY - baseY) * t;
    const scale = Math.pow(0.7, k);
    const hScale = 1 - 0.055 * k;
    const alpha = isSilent ? alphaBase : alphaBase * Math.pow(0.62, k);

    ctx.lineWidth = Math.max(1, baseWidth * (0.5 + 0.5 * scale));
    ctx.strokeStyle = isSilent
      ? `rgba(148, 163, 184, ${alpha})`
      : `rgba(${R}, ${G}, ${B}, ${alpha})`;

    ctx.beginPath();
    for (let i = 0; i < timeData.length; i += step) {
      const normX = i / (timeData.length - 1) - 0.5;
      const x = cx + normX * w * hScale;
      const y = yCenter + timeData[i] * ampH * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
