/**
 * Computes exact CSS object-cover crop/scale transform so MediaPipe normalized
 * landmarks [0..1] align pixel-for-pixel with the mirrored <video> element
 * regardless of viewport aspect ratio.
 */

export interface ObjectCoverTransform {
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
}

export function computeObjectCoverTransform(
  videoW: number,
  videoH: number,
  viewW: number,
  viewH: number,
): ObjectCoverTransform {
  if (videoW <= 0 || videoH <= 0 || viewW <= 0 || viewH <= 0) {
    return { drawW: viewW, drawH: viewH, offsetX: 0, offsetY: 0 };
  }

  const videoAspect = videoW / videoH;
  const viewAspect = viewW / viewH;

  if (viewAspect > videoAspect) {
    // Viewport is wider than video -> width matches, top/bottom cropped
    const drawW = viewW;
    const drawH = viewW / videoAspect;
    return {
      drawW,
      drawH,
      offsetX: 0,
      offsetY: (viewH - drawH) * 0.5,
    };
  }

  // Viewport is taller than video -> height matches, left/right cropped
  const drawH = viewH;
  const drawW = viewH * videoAspect;
  return {
    drawW,
    drawH,
    offsetX: (viewW - drawW) * 0.5,
    offsetY: 0,
  };
}

export function mapLandmarkToView(
  lm: { x: number; y: number },
  transform: ObjectCoverTransform,
  mirrorX = true,
): { x: number; y: number } {
  const nx = mirrorX ? 1 - lm.x : lm.x;
  return {
    x: transform.offsetX + nx * transform.drawW,
    y: transform.offsetY + lm.y * transform.drawH,
  };
}
