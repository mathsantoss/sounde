import {
  formatFrequency,
  frequencyToNeonHex,
  frequencyToNoteInfo,
  getSpectrumBand,
  type MasterSettings,
  type StringConfig,
} from '@sounde/shared';
import { computeStringLayouts } from './NeonStringRenderer';

/**
 * Draws the static background layer (architectural grid, horizontal string guides,
 * and optional fixed labels) on a dedicated background <canvas>.
 * Only redrawn on resize or when string list/settings actually change.
 */
export function renderStaticStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strings: StringConfig[],
  master: MasterSettings,
): void {
  ctx.clearRect(0, 0, width, height);

  // Architectural studio grid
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

  // Horizontal string guide rails & fixed reference labels
  const layouts = computeStringLayouts(width, height, strings);
  const isCompact = width < 560;
  const isTiny = width < 380;

  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    ctx.moveTo(l.x1 - 22, l.y);
    ctx.lineTo(l.x2 + 22, l.y);
  }
  ctx.stroke();
  ctx.restore();

  if (!master.showLabels) return;

  ctx.save();
  ctx.textBaseline = 'middle';
  for (let i = 0; i < layouts.length; i++) {
    const { string: s, x1, x2, y } = layouts[i];
    const color = s.colorMode === 'custom' ? s.customColor : frequencyToNeonHex(s.frequency);
    const note = frequencyToNoteInfo(s.frequency);
    const band = getSpectrumBand(s.frequency);

    if (isCompact) {
      const labelY = y - Math.max(14, s.thickness + 10);
      const safeLeft = Math.max(14, x1);
      const safeRight = Math.min(width - 14, x2);
      const showRightOnRow = safeRight - safeLeft > 150 && !isTiny;

      ctx.textAlign = 'left';
      ctx.font = '600 10px "Space Grotesk", sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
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
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.fillText(
        showRightOnRow
          ? `${band.label} · ${Math.round(s.lengthRatio * 100)}%`
          : `${Math.round(s.lengthRatio * 100)}%`,
        width - 14,
        labelY,
      );
    } else {
      ctx.font = '600 11px "Space Grotesk", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.86)';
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
  }
  ctx.restore();
}
