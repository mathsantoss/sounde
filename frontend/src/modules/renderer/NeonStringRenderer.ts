import {
  formatFrequency,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  getSpectrumBand,
  type MasterSettings,
  type StringConfig,
} from '@sounde/shared';
import type { StringPhysics } from '../physics/StringPhysics';

export interface StringLayout {
  string: StringConfig;
  x1: number;
  x2: number;
  y: number;
  length: number;
  color: string;
}

export interface RenderFrameParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  strings: StringConfig[];
  selectedId: string | null;
  hoveredId: string | null;
  master: MasterSettings;
  physics: StringPhysics;
  freqData: Uint8Array<ArrayBuffer>;
  timeData: Float32Array<ArrayBuffer>;
  sampleRate: number;
  pointerPos: { x: number; y: number } | null;
  /** When true, static grid/guides/labels are already painted on the background canvas. */
  skipStaticLayer?: boolean;
  /** Optional hand landmarks overlay (normalized 0..1 coordinates from MediaPipe). */
  handLandmarks?: Array<Array<{ x: number; y: number }>>;
}

// Reusable scratch buffers to avoid per-frame GC allocations
const MAX_SEGMENTS = 96;
const scratchX = new Float32Array(MAX_SEGMENTS + 1);
const scratchY = new Float32Array(MAX_SEGMENTS + 1);

// Cached color lookup so frequencyToNeonHex isn't recomputed 96×60 times/sec
const spectrumBarColors: string[] = [];
function getBarColor(index: number, bars: number): string {
  if (spectrumBarColors.length !== bars) {
    spectrumBarColors.length = 0;
    const minLog = Math.log(20);
    const maxLog = Math.log(20000);
    for (let i = 0; i < bars; i++) {
      const f0 = Math.exp(minLog + (i / bars) * (maxLog - minLog));
      const f1 = Math.exp(minLog + ((i + 1) / bars) * (maxLog - minLog));
      spectrumBarColors.push(`${frequencyToNeonHex(Math.sqrt(f0 * f1))}42`);
    }
  }
  return spectrumBarColors[index];
}

export function computeStringLayouts(
  width: number,
  height: number,
  strings: StringConfig[],
): StringLayout[] {
  const count = strings.length;
  if (count === 0) return [];

  const isCompact = width < 560;
  const padX = isCompact
    ? Math.max(18, Math.min(26, width * 0.06))
    : Math.min(132, Math.max(112, width * 0.14));
  const maxSpan = Math.max(120, width - padX * 2);
  const topPad = isCompact ? 56 : 76;
  const bottomPad = isCompact ? 88 : 128;
  const usableH = Math.max(160, height - topPad - bottomPad);
  const step = count === 1 ? 0 : usableH / (count - 1);

  return strings.map((s, idx) => {
    const length = Math.max(isCompact ? 96 : 140, maxSpan * s.lengthRatio);
    const x1 = (width - length) / 2;
    const x2 = x1 + length;
    const y = count === 1 ? topPad + usableH / 2 : topPad + idx * step;
    const color = s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
    return { string: s, x1, x2, y, length, color };
  });
}

export function resolveStringColor(s: StringConfig): string {
  return s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
}

/**
 * High-FPS Canvas 2D neon renderer.
 * Uses layered additive translucent strokes instead of expensive ctx.shadowBlur
 * Gaussian passes — delivers richer neon glow at 10–30x faster frame times.
 */
export function renderNeonStage(params: RenderFrameParams): StringLayout[] {
  const {
    ctx,
    width,
    height,
    strings,
    selectedId,
    hoveredId,
    master,
    physics,
    freqData,
    timeData,
    sampleRate,
    pointerPos,
    skipStaticLayer = false,
    handLandmarks,
  } = params;

  ctx.clearRect(0, 0, width, height);

  if (!skipStaticLayer) {
    drawStudioGrid(ctx, width, height);
  }

  if (master.showSpectrum && freqData.length > 0) {
    drawLogSpectrum(ctx, width, height, freqData, sampleRate);
  }

  if (master.showWaveform && timeData.length > 0) {
    drawOscilloscopeRibbon(ctx, width, height, timeData);
  }

  const layouts = computeStringLayouts(width, height, strings);
  const anySolo = strings.some((s) => s.solo);
  const baseSegments = strings.length > 14 ? 44 : 68;

  for (let idx = 0; idx < layouts.length; idx++) {
    const layout = layouts[idx];
    const { string: s, x1, x2, y, length, color } = layout;
    const isSelected = s.id === selectedId;
    const isHovered = s.id === hoveredId;
    const isMuted = s.muted || (anySolo && !s.solo);
    const state = physics.getState(s.id);
    const energy = state.energy;

    // Subtle horizontal span guide (only when static layer isn't used)
    if (!skipStaticLayer) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x1 - 22, y);
      ctx.lineTo(x2 + 22, y);
      ctx.stroke();
    }

    // Fast path: static straight string when energy is zero
    const isResting = energy <= 0.004;
    const segments = isResting ? 1 : Math.min(MAX_SEGMENTS, baseSegments);
    const maxAmp = Math.min(34, Math.max(14, 18 + s.thickness * 2.2));

    if (isResting) {
      scratchX[0] = x1;
      scratchY[0] = y;
      scratchX[1] = x2;
      scratchY[1] = y;
    } else {
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        scratchX[i] = x1 + u * length;
        scratchY[i] = y + physics.sampleDisplacement(s, u, maxAmp);
      }
    }

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(scratchX[0], scratchY[0]);
      for (let i = 1; i <= segments; i++) {
        ctx.lineTo(scratchX[i], scratchY[i]);
      }
    };

    const muteAlpha = isMuted ? 0.25 : 1;
    const boost = (1 + energy * 0.65 + (isSelected ? 0.3 : 0) + (isHovered ? 0.18 : 0)) * s.glowIntensity;

    // Layered additive neon glow (ZERO shadowBlur CPU penalty!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;

    // Outer soft aura
    ctx.lineWidth = s.thickness * (4.2 + energy * 2.4);
    ctx.globalAlpha = muteAlpha * Math.min(0.24, 0.075 * boost);
    tracePath();
    ctx.stroke();

    // Mid neon halo
    ctx.lineWidth = s.thickness * (2.2 + energy * 1.1);
    ctx.globalAlpha = muteAlpha * Math.min(0.45, 0.16 * boost);
    tracePath();
    ctx.stroke();

    // Crisp neon body
    ctx.lineWidth = s.thickness * (1.05 + energy * 0.25);
    ctx.globalAlpha = muteAlpha * Math.min(1, 0.78 + energy * 0.22);
    tracePath();
    ctx.stroke();

    // White incandescent core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.85, s.thickness * 0.34);
    ctx.globalAlpha = muteAlpha * (isSelected ? 0.96 : Math.min(0.92, 0.56 + energy * 0.36));
    tracePath();
    ctx.stroke();
    ctx.restore();

    // Standing-wave harmonic nodes
    if (master.showNodes && energy > 0.08) {
      const nodeCount = s.harmonics > 0.7 ? 3 : 2;
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = muteAlpha * Math.min(0.65, energy * 0.55);
      for (let n = 1; n < nodeCount; n++) {
        const nx = x1 + (n / nodeCount) * length;
        ctx.beginPath();
        ctx.arc(nx, y, 2.2 + energy * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawAnchorPeg(ctx, x1, y, color, isSelected, energy, muteAlpha);
    drawAnchorPeg(ctx, x2, y, color, isSelected, energy, muteAlpha);

    if (master.showLabels && !skipStaticLayer) {
      const note = frequencyToNoteInfo(s.frequency);
      const band = getSpectrumBand(s.frequency);
      const isCompact = width < 560;
      const isTiny = width < 380;

      ctx.save();
      ctx.globalAlpha = muteAlpha;
      ctx.textBaseline = 'middle';

      if (isCompact) {
        // Mobile-first: draw labels cleanly ABOVE the string, clamped inside viewport edges
        const labelY = y - Math.max(14, s.thickness + 10);
        const safeLeft = Math.max(14, x1);
        const safeRight = Math.min(width - 14, x2);
        const showRightOnRow = safeRight - safeLeft > 150 && !isTiny;

        ctx.textAlign = 'left';
        ctx.font = '600 10px "Space Grotesk", sans-serif';
        ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(226, 232, 240, 0.9)';
        ctx.fillText(s.label, 14, labelY);

        const labelWidth = ctx.measureText(s.label).width;
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(
          `${formatFrequency(s.frequency)} · ${note.label}`,
          14 + labelWidth + 6,
          labelY,
        );

        ctx.textAlign = 'right';
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.fillText(
          showRightOnRow
            ? `${band.label} · ${Math.round(s.lengthRatio * 100)}%`
            : `${Math.round(s.lengthRatio * 100)}%`,
          width - 14,
          labelY,
        );
      } else {
        // Tablet/Desktop: crisp side labels with guaranteed horizontal padding
        ctx.font = '600 11px "Space Grotesk", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(226, 232, 240, 0.85)';
        ctx.fillText(s.label, x1 - 14, y - 6);

        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = color;
        ctx.fillText(`${formatFrequency(s.frequency)} · ${note.label}`, x1 - 14, y + 7);

        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.fillText(band.label, x2 + 14, y - 6);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.fillText(`${Math.round(s.lengthRatio * 100)}% len`, x2 + 14, y + 7);
      }
      ctx.restore();
    }
  }

  drawParticles(ctx, physics);

  if (pointerPos) {
    const grad = ctx.createRadialGradient(
      pointerPos.x,
      pointerPos.y,
      0,
      pointerPos.x,
      pointerPos.y,
      26,
    );
    grad.addColorStop(0, 'rgba(0, 229, 255, 0.22)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pointerPos.x, pointerPos.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  if (handLandmarks && handLandmarks.length > 0) {
    drawHandLandmarks(ctx, width, height, handLandmarks);
  }

  return layouts;
}

function drawHandLandmarks(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: Array<Array<{ x: number; y: number }>>,
): void {
  ctx.save();
  for (let h = 0; h < hands.length; h++) {
    const lm = hands[h];
    const color = h === 0 ? '#00e5ff' : '#ff4df0';
    ctx.fillStyle = color;
    ctx.strokeStyle = `${color}88`;
    ctx.lineWidth = 1.5;

    for (let i = 0; i < lm.length; i++) {
      // Mirror horizontally for natural AR feel
      const px = (1 - lm[i].x) * width;
      const py = lm[i].y * height;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(px, py, isTip ? 5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStudioGrid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.036)';
  ctx.lineWidth = 1;
  const stepX = Math.max(52, width / 16);
  ctx.beginPath();
  for (let x = stepX; x < width; x += stepX) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  const stepY = 58;
  for (let y = stepY; y < height; y += stepY) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawLogSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array<ArrayBuffer>,
  sampleRate: number,
): void {
  const bars = 72;
  const barWidth = width / bars;
  const maxBarH = height * 0.26;
  const nyquist = sampleRate / 2;
  const minLog = Math.log(20);
  const maxLog = Math.log(20000);
  const spanLog = maxLog - minLog;

  for (let i = 0; i < bars; i++) {
    const f0 = Math.exp(minLog + (i / bars) * spanLog);
    const f1 = Math.exp(minLog + ((i + 1) / bars) * spanLog);
    const bin0 = Math.max(0, Math.floor((f0 / nyquist) * freqData.length));
    const bin1 = Math.min(
      freqData.length - 1,
      Math.max(bin0, Math.ceil((f1 / nyquist) * freqData.length)),
    );

    let peak = 0;
    for (let b = bin0; b <= bin1; b++) {
      if (freqData[b] > peak) peak = freqData[b];
    }
    if (peak < 5) continue;

    const bh = (peak / 255) * maxBarH;
    ctx.fillStyle = getBarColor(i, bars);
    ctx.fillRect(i * barWidth + 1, height - bh, Math.max(1.5, barWidth - 2), bh);
  }
}

function drawOscilloscopeRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeData: Float32Array<ArrayBuffer>,
): void {
  const baseY = height - 64;
  const step = 4;
  const slice = width / (timeData.length - 1);
  let hasEnergy = false;

  ctx.beginPath();
  for (let i = 0; i < timeData.length; i += step) {
    const v = timeData[i];
    if (Math.abs(v) > 0.005) hasEnergy = true;
    const x = i * slice;
    const y = baseY + v * 52;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = hasEnergy ? 'rgba(0, 229, 255, 0.34)' : 'rgba(148, 163, 184, 0.09)';
  ctx.lineWidth = hasEnergy ? 1.5 : 1;
  ctx.stroke();
}

function drawAnchorPeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  isSelected: boolean,
  energy: number,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  // Soft outer halo circle instead of shadowBlur
  if (energy > 0.05 || isSelected) {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * Math.min(0.32, 0.14 + energy * 0.2);
    ctx.beginPath();
    ctx.arc(x, y, 10 + energy * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
  }

  const r = isSelected ? 6.2 : 4.8;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#090d1b';
  ctx.fill();
  ctx.lineWidth = isSelected ? 2 : 1.5;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, physics: StringPhysics): void {
  const list = physics.particles;
  if (list.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    const r = p.size * p.life;
    if (r <= 0.2) continue;
    ctx.fillStyle = p.color;
    // Outer soft dot + inner bright dot (no shadowBlur!)
    ctx.globalAlpha = p.life * 0.35;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
