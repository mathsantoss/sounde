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
}

export function computeStringLayouts(
  width: number,
  height: number,
  strings: StringConfig[],
): StringLayout[] {
  const count = strings.length;
  if (count === 0) return [];

  const padX = Math.min(96, Math.max(42, width * 0.08));
  const maxSpan = Math.max(180, width - padX * 2);
  const topPad = 76;
  const bottomPad = 128;
  const usableH = Math.max(160, height - topPad - bottomPad);
  const step = count === 1 ? 0 : usableH / (count - 1);

  return strings.map((s, idx) => {
    const length = Math.max(140, maxSpan * s.lengthRatio);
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
  } = params;

  ctx.clearRect(0, 0, width, height);

  // Subtle architectural grid
  drawStudioGrid(ctx, width, height);

  // Background FFT spectrum (log-mapped 20Hz..20kHz)
  if (master.showSpectrum && freqData.length > 0) {
    drawLogSpectrum(ctx, width, height, freqData, sampleRate);
  }

  // Oscilloscope center ribbon
  if (master.showWaveform && timeData.length > 0) {
    drawOscilloscopeRibbon(ctx, width, height, timeData);
  }

  const layouts = computeStringLayouts(width, height, strings);
  const anySolo = strings.some((s) => s.solo);

  for (const layout of layouts) {
    const { string: s, x1, x2, y, length, color } = layout;
    const isSelected = s.id === selectedId;
    const isHovered = s.id === hoveredId;
    const isMuted = s.muted || (anySolo && !s.solo);
    const state = physics.getState(s.id);
    const energy = state.energy;

    ctx.save();
    if (isMuted) {
      ctx.globalAlpha = 0.28;
    }

    // Subtle horizontal guide line showing max stage span
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1 - 22, y);
    ctx.lineTo(x2 + 22, y);
    ctx.stroke();

    // Sample vibrating wave curve
    const segments = Math.max(48, Math.min(120, Math.round(length / 7)));
    const maxAmp = Math.min(34, Math.max(14, 18 + s.thickness * 2.2));
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const px = x1 + u * length;
      const disp = physics.sampleDisplacement(s, u, maxAmp);
      points.push({ x: px, y: y + disp });
    }

    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
    };

    const glowPower = s.glowIntensity * (1 + energy * 0.9 + (isSelected ? 0.35 : 0) + (isHovered ? 0.2 : 0));

    // Pass 1: wide outer neon aura
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = s.thickness * (2.6 + energy * 1.4);
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.min(48, 16 * glowPower);
    ctx.globalAlpha = isMuted ? 0.14 : Math.min(0.55, 0.22 + energy * 0.24);
    buildPath();
    ctx.stroke();
    ctx.restore();

    // Pass 2: vivid neon body
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = s.thickness * (1.05 + energy * 0.28);
    ctx.shadowColor = color;
    ctx.shadowBlur = Math.min(32, 12 * glowPower);
    buildPath();
    ctx.stroke();
    ctx.restore();

    // Pass 3: white-hot incandescent core
    ctx.save();
    ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.9)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.9, s.thickness * 0.36);
    ctx.globalAlpha = isMuted ? 0.2 : Math.min(1, 0.72 + energy * 0.28);
    buildPath();
    ctx.stroke();
    ctx.restore();

    // Standing-wave harmonic nodes markers
    if (master.showNodes && energy > 0.06) {
      const nodeCount = s.harmonics > 0.7 ? 3 : 2;
      for (let n = 1; n < nodeCount; n++) {
        const nu = n / nodeCount;
        const nx = x1 + nu * length;
        ctx.beginPath();
        ctx.arc(nx, y, 2.2 + energy * 1.6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = Math.min(0.65, energy * 0.55);
        ctx.fill();
      }
      ctx.globalAlpha = isMuted ? 0.28 : 1;
    }

    // Left and right bridge anchor pegs
    drawAnchorPeg(ctx, x1, y, color, isSelected, energy);
    drawAnchorPeg(ctx, x2, y, color, isSelected, energy);

    // Floating labels (frequency, note, band)
    if (master.showLabels) {
      const note = frequencyToNoteInfo(s.frequency);
      const band = getSpectrumBand(s.frequency);

      ctx.font = `600 11px "Space Grotesk", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(226, 232, 240, 0.85)';
      ctx.fillText(s.label, x1 - 14, y - 6);

      ctx.font = `500 10px "JetBrains Mono", monospace`;
      ctx.fillStyle = color;
      ctx.fillText(`${formatFrequency(s.frequency)} · ${note.label}`, x1 - 14, y + 7);

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.fillText(`${band.label}`, x2 + 14, y - 6);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.fillText(`${Math.round(s.lengthRatio * 100)}% len`, x2 + 14, y + 7);
    }

    ctx.restore();
  }

  // Pluck energy spark particles
  drawParticles(ctx, physics);

  // Subtle interactive strum cursor glow
  if (pointerPos) {
    const grad = ctx.createRadialGradient(
      pointerPos.x,
      pointerPos.y,
      0,
      pointerPos.x,
      pointerPos.y,
      28,
    );
    grad.addColorStop(0, 'rgba(0, 229, 255, 0.25)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pointerPos.x, pointerPos.y, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  return layouts;
}

function drawStudioGrid(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.038)';
  ctx.lineWidth = 1;
  const stepX = Math.max(48, width / 18);
  for (let x = stepX; x < width; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  const stepY = 56;
  for (let y = stepY; y < height; y += stepY) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLogSpectrum(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freqData: Uint8Array<ArrayBuffer>,
  sampleRate: number,
): void {
  const bars = 96;
  const barWidth = width / bars;
  const maxBarH = height * 0.28;
  const nyquist = sampleRate / 2;
  const minLog = Math.log(20);
  const maxLog = Math.log(20000);

  ctx.save();
  for (let i = 0; i < bars; i++) {
    const f0 = Math.exp(minLog + (i / bars) * (maxLog - minLog));
    const f1 = Math.exp(minLog + ((i + 1) / bars) * (maxLog - minLog));
    const bin0 = Math.max(0, Math.floor((f0 / nyquist) * freqData.length));
    const bin1 = Math.min(freqData.length - 1, Math.max(bin0, Math.ceil((f1 / nyquist) * freqData.length)));

    let peak = 0;
    for (let b = bin0; b <= bin1; b++) {
      if (freqData[b] > peak) peak = freqData[b];
    }

    const norm = peak / 255;
    if (norm < 0.015) continue;

    const bh = norm * maxBarH;
    const midFreq = Math.sqrt(f0 * f1);
    const color = frequencyToNeonHex(midFreq);
    const x = i * barWidth;

    const grad = ctx.createLinearGradient(x, height, x, height - bh);
    grad.addColorStop(0, `${color}38`);
    grad.addColorStop(1, `${color}08`);
    ctx.fillStyle = grad;
    ctx.fillRect(x + 1, height - bh, Math.max(1, barWidth - 2), bh);
  }
  ctx.restore();
}

function drawOscilloscopeRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeData: Float32Array<ArrayBuffer>,
): void {
  ctx.save();
  const baseY = height - 64;
  ctx.beginPath();
  const slice = width / (timeData.length - 1);
  let hasEnergy = false;
  for (let i = 0; i < timeData.length; i += 2) {
    const v = timeData[i];
    if (Math.abs(v) > 0.004) hasEnergy = true;
    const x = i * slice;
    const y = baseY + v * 52;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = hasEnergy ? 'rgba(0, 229, 255, 0.35)' : 'rgba(148, 163, 184, 0.1)';
  ctx.lineWidth = hasEnergy ? 1.6 : 1;
  ctx.stroke();
  ctx.restore();
}

function drawAnchorPeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  isSelected: boolean,
  energy: number,
): void {
  ctx.save();
  const r = isSelected ? 6.5 : 5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#090d1b';
  ctx.fill();
  ctx.lineWidth = isSelected ? 2.2 : 1.6;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10 + energy * 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, physics: StringPhysics): void {
  if (physics.particles.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of physics.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
