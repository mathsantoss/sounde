/**
 * Pure geometry helpers for exact anti-tunneling pluck detection
 * and non-linear velocity response curves.
 */

export function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const cdx = dx - cx;
  const cdy = dy - cy;
  const denom = abx * cdy - aby * cdx;

  if (Math.abs(denom) < 1e-6) {
    // Parallel / collinear fallback: check bounding box overlap near horizontal string
    const minX = Math.min(cx, dx) - 8;
    const maxX = Math.max(cx, dx) + 8;
    return (
      Math.abs(by - cy) < 10 &&
      Math.max(ax, bx) >= minX &&
      Math.min(ax, bx) <= maxX
    );
  }

  const acx = cx - ax;
  const acy = cy - ay;
  const t = (acx * cdy - acy * cdx) / denom;
  const u = (acx * aby - acy * abx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

/**
 * Maps raw gesture speed (px/frame or normalized speed) to velocity [0.18..1]
 * using a non-linear musical response curve: vel^0.7.
 */
export function velocityCurve(speed: number, maxSpeed = 42): number {
  const norm = Math.min(1, Math.max(0, speed / Math.max(1, maxSpeed)));
  return Math.min(1, Math.max(0.18, Math.pow(norm, 0.7)));
}

/**
 * Computes normalized pluck position [0.05..0.95] along a horizontal string segment.
 */
export function clampPluckPosition(x: number, x1: number, length: number): number {
  if (length <= 1) return 0.5;
  return Math.min(0.95, Math.max(0.05, (x - x1) / length));
}
