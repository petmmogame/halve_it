/**
 * Turning a player's freehand loop into a fair puzzle shape. The drawing
 * screen uses this for instant feedback; the server runs it again on every
 * posted shape, so a challenge can only ever hold shapes that pass.
 */
import type { Pt, Shape } from './geometry';
import { OUTLINE_QUALITY, fit, isWellFormed } from './quality';

export const SHAPES_PER_CHALLENGE = 5;
/** Drawn outlines are simplified to at most this many points. */
export const MAX_DRAWN_POINTS = 64;
/** Loops smaller than this across (board units) are too small to read as a shape. */
const MIN_SPAN = 12;

export type DrawingProblem = 'too-small' | 'crossing' | 'unfair';

const distanceToSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Ramer–Douglas–Peucker on an open run of points. */
const simplifyRun = (pts: Pt[], tolerance: number): Pt[] => {
  if (pts.length < 3) return pts;
  const first = pts[0] as Pt;
  const last = pts[pts.length - 1] as Pt;
  let worst = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distanceToSegment(pts[i] as Pt, first, last);
    if (d > worst) {
      worst = d;
      at = i;
    }
  }
  if (worst <= tolerance) return [first, last];
  return [...simplifyRun(pts.slice(0, at + 1), tolerance).slice(0, -1), ...simplifyRun(pts.slice(at), tolerance)];
};

/** Simplifies a closed ring, split at its two farthest-apart points so both halves keep their shape. */
export const simplifyRing = (pts: Pt[], tolerance: number): Pt[] => {
  let far = 0;
  let best = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot((pts[i] as Pt)[0] - (pts[0] as Pt)[0], (pts[i] as Pt)[1] - (pts[0] as Pt)[1]);
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const one = simplifyRun(pts.slice(0, far + 1), tolerance);
  const two = simplifyRun([...pts.slice(far), pts[0] as Pt], tolerance);
  return [...one.slice(0, -1), ...two.slice(0, -1)];
};

const turn = (a: Pt, b: Pt, c: Pt): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const segmentsCross = (a: Pt, b: Pt, c: Pt, d: Pt): boolean =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

/** Whether the closed loop crosses itself anywhere, including the closing edge. */
export const crossesItself = (pts: readonly Pt[]): boolean => {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      // The first and last edges share a corner; they can't cross.
      if (i === 0 && j === n - 1) continue;
      const a = pts[i] as Pt;
      const b = pts[(i + 1) % n] as Pt;
      const c = pts[j] as Pt;
      const d = pts[(j + 1) % n] as Pt;
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
};

/** A finished drawing: the loop as drawn on the board, closed between its last and first points. */
export const shapeFromDrawing = (drawn: readonly Pt[]): { shape: Shape } | { problem: DrawingProblem } => {
  const xs = drawn.map((p) => p[0]);
  const ys = drawn.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (drawn.length < 4 || !(span >= MIN_SPAN)) return { problem: 'too-small' };
  let tolerance = 0.6;
  let pts = simplifyRing([...drawn], tolerance);
  while (pts.length > MAX_DRAWN_POINTS) {
    tolerance *= 1.3;
    pts = simplifyRing([...drawn], tolerance);
  }
  if (pts.length < 3) return { problem: 'too-small' };
  if (crossesItself(pts)) return { problem: 'crossing' };
  const shape: Shape = { kind: 'drawn', rings: fit([{ pts, hole: false }], 0) };
  return isWellFormed(shape, OUTLINE_QUALITY) ? { shape } : { problem: 'unfair' };
};
