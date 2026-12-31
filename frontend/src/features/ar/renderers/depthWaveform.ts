/**
 * Smooth glowing horizontal ribbon waveform inspired by the reference screenshot
 * & gesture-synth-weld, using the SOUNDE neon degree palette:
 * - Clean central gap framing the chord label & roman numeral
 * - 2..5 silky harmonic sine-like ribbons radiating outward left & right
 * - Color smoothly lerps per gesture/scale degree (I-VII neon spectrum)
 * - Driven by real audio RMS + smoothed time-domain energy + phase flow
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

export const DEGREE_HEX: string[] = [
  '#00e5ff',
  '#ff4da6',
  '#b84dff',
  '#ffbe0b',
  '#00f59b',
  '#ff3b5c',
  '#4d7cff',
];

export function degreeColorCss(degreeIndex: number, alpha = 1): string {
  const [r, g, b] = DEGREE_RGB[Math.min(6, Math.max(0, degreeIndex))];
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function lerpDegreeRgb(
  current: { r: number; g: number; b: number },
  degreeIndex: number,
  rate = 0.14,
): [number, number, number] {
  const target = DEGREE_RGB[Math.min(6, Math.max(0, degreeIndex))];
  current.r += (target[0] - current.r) * rate;
  current.g += (target[1] - current.g) * rate;
  current.b += (target[2] - current.b) * rate;
  return [
    Math.max(0, Math.min(255, Math.round(current.r))),
    Math.max(0, Math.min(255, Math.round(current.g))),
    Math.max(0, Math.min(255, Math.round(current.b))),
  ];
}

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
  /** Accumulated continuous phase for organic flowing ribbons */
  phase: number;
  /** Y coordinate of the center waveform axis (matches chord display) */
  centerY: number;
  /** Half-width of the central gap reserved for the chord label */
  gapHalfWidth?: number;
  /** Whether the waveform ribbons should be drawn */
  enabled?: boolean;
}

/**
 * Draws a single side (-1 left or +1 right) of a smooth tapered harmonic ribbon.
 */
function traceSideRibbon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  centerY: number,
  side: -1 | 1,
  gapHalf: number,
  sideSpan: number,
  ribbonIdx: number,
  phase: number,
  ampPx: number,
  audioBump: number,
  isSilent: boolean,
): void {
  const segments = 68;
  const freqMul = 1.65 + ribbonIdx * 0.42;
  const phaseShift = ribbonIdx * 1.15;
  const ampScale = isSilent ? 0.14 : Math.max(0.45, 1 - ribbonIdx * 0.17);
  const speedMul = ribbonIdx % 2 === 0 ? 1 : -0.82;

  ctx.beginPath();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; // 0 near center chord label -> 1 near screen edge
    const x = cx + side * (gapHalf + t * sideSpan);

    // Smoothly opens out from 0 at the chord gap, swells cleanly across the viewport
    const openEnv = Math.sin(Math.min(1, t * 1.18) * Math.PI * 0.5);
    const edgeEnv = 1 - 0.12 * Math.pow(t, 3);
    const env = Math.pow(openEnv, 1.35) * edgeEnv;

    const w1 = Math.sin(t * Math.PI * freqMul * 2.1 - phase * speedMul + phaseShift);
    const w2 = Math.sin(t * Math.PI * (freqMul * 1.35) + phase * 0.65 - phaseShift * 0.5);
    const wave = (w1 * 0.72 + w2 * 0.28) * (ampPx + audioBump * 18) * ampScale * env;
    const y = centerY + wave;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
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
  phase,
  centerY,
  gapHalfWidth = 58,
  enabled = true,
}: DepthWaveformParams): void {
  if (!enabled) return;

  let sumSq = 0;
  let peak = 0;
  if (timeData.length > 0) {
    for (let i = 0; i < timeData.length; i++) {
      const v = Math.abs(timeData[i]);
      sumSq += v * v;
      if (v > peak) peak = v;
    }
  }
  const rms = timeData.length > 0 ? Math.sqrt(sumSq / timeData.length) : 0;

  const isSilent = muted || (!handsPresent && rms < 0.004);
  const [rawR, rawG, rawB] = lerpDegreeRgb(lerpColor, degreeIndex, 0.12);
  const brightness = 1 + 0.22 * Math.max(-1, Math.min(1, rightTilt));
  const R = Math.max(0, Math.min(255, Math.round(rawR * brightness)));
  const G = Math.max(0, Math.min(255, Math.round(rawG * brightness)));
  const B = Math.max(0, Math.min(255, Math.round(rawB * brightness)));

  const cx = w * 0.5;
  const clampedCenterY = Math.max(60, Math.min(h - 32, centerY));
  const gapHalf = Math.min(gapHalfWidth, w * 0.16);
  const sideSpan = Math.max(40, cx - gapHalf);

  // 2..4 crisp layered ribbons matching the reference image (up to 5 for 9th chords)
  const count = isSilent ? 2 : Math.max(2, Math.min(5, lineCount));
  const energy = Math.min(1, rms * 5.2);
  const ampPx = isSilent ? 6 : 12 + energy * 24;
  const audioBump = Math.min(1, peak * 1.4);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const side of [-1, 1] as const) {
    for (let k = count - 1; k >= 0; k--) {
      const isPrimary = k === 0;
      const baseAlpha = isSilent
        ? isPrimary ? 0.34 : 0.16
        : isPrimary ? 0.92 : Math.max(0.24, 0.68 - k * 0.14);

      const strokeRgb = isSilent ? '148, 163, 184' : `${R}, ${G}, ${B}`;

      // Soft outer neon glow pass
      if (!isSilent && k <= 2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(${strokeRgb}, ${baseAlpha * (isPrimary ? 0.34 : 0.18)})`;
        ctx.lineWidth = isPrimary ? 5.5 + energy * 3.5 : 3.2;
        traceSideRibbon(ctx, cx, clampedCenterY, side, gapHalf, sideSpan, k, phase, ampPx, audioBump, isSilent);
        ctx.stroke();
        ctx.restore();
      }

      // Crisp core ribbon line
      ctx.strokeStyle = `rgba(${strokeRgb}, ${baseAlpha})`;
      ctx.lineWidth = isPrimary ? 1.85 + energy * 0.85 : Math.max(0.95, 1.35 - k * 0.18);
      traceSideRibbon(ctx, cx, clampedCenterY, side, gapHalf, sideSpan, k, phase, ampPx, audioBump, isSilent);
      ctx.stroke();

      // Subtle hot highlight on the primary ribbon
      if (!isSilent && isPrimary) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + energy * 0.25})`;
        ctx.lineWidth = 0.85;
        traceSideRibbon(ctx, cx, clampedCenterY, side, gapHalf, sideSpan, k, phase, ampPx, audioBump, isSilent);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}
