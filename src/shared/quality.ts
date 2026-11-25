/**
 * Placing shapes on the board and the fairness check every puzzle shape must
 * pass. Kept apart from the generator so the browser can check drawings
 * without loading the generator or the outline pool.
 */
import { type Pt, type Ring, type Shape, ringArea, shapeArea } from './geometry';

/** Rotates, then fits the shape into the middle of the 100x100 board. */
export const fit = (rings: Ring[], rotation: number): Ring[] => {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const turned = rings.map((r) => ({
    hole: r.hole,
    pts: r.pts.map((p): Pt => [p[0] * cos - p[1] * sin, p[0] * sin + p[1] * cos]),
  }));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of turned) {
    for (const p of r.pts) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
  }
  const scale = 68 / Math.max(maxX - minX, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const round = (n: number): number => Math.round(n * 100) / 100;
  return turned.map((r) => ({
    hole: r.hole,
    pts: r.pts.map((p): Pt => [round(50 + (p[0] - cx) * scale), round(50 + (p[1] - cy) * scale)]),
  }));
};

/** Quality limits, in board units (the board is 100×100, shapes span 68). */
export const QUALITY = {
  /** Each solid piece must be at least this thick: 2·area ÷ perimeter, about a strip's width. */
  minThickness: 8,
  /**
   * Every separate piece must hold at least this share of the total area,
   * divided by the number of pieces: 20% each for two, about 13% for three.
   */
  minPieceShare: 0.4,
  /** Every separate piece must also hold at least this share, however many there are (off by default). */
  minPieceShareEach: 0,
  /** The shape's bounding box must not be narrower than this fraction of its length. */
  minAspect: 0.45,
  /** Total area must be at least this much of the board, so nothing reads as a crumb. */
  minArea: 900,
  /** A hole must keep at least this much material between it and the outer edge. */
  minRim: 6,
  /** Separate pieces, and separate holes, must stay at least this far apart. */
  minGap: 4,
};

export type Quality = typeof QUALITY;

/**
 * Looser limits for real-world outlines (countries, objects). A coastline or a
 * guitar neck is never the unfair sliver the default limits guard against.
 */
export const OUTLINE_QUALITY: Quality = { ...QUALITY, minThickness: 6, minAspect: 0.4 };

const inside = (p: Pt, ring: readonly Pt[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Smallest distance from any point of one outline to the edges of another. */
const gapBetween = (from: readonly Pt[], to: readonly Pt[]): number => {
  let best = Infinity;
  for (const p of from) {
    for (let i = 0; i < to.length; i++) {
      const a = to[i];
      const b = to[(i + 1) % to.length];
      if (a && b) best = Math.min(best, distanceToSegment(p, a, b));
    }
  }
  return best;
};

/** True when two outlines neither overlap nor come closer than `gap`. */
const apart = (a: readonly Pt[], b: readonly Pt[], gap: number): boolean =>
  !a.some((p) => inside(p, b)) &&
  !b.some((p) => inside(p, a)) &&
  Math.min(gapBetween(a, b), gapBetween(b, a)) >= gap;

const perimeter = (pts: readonly Pt[]): number =>
  pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length] ?? p;
    return sum + Math.hypot(q[0] - p[0], q[1] - p[1]);
  }, 0);

const distanceToSegment = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Which fairness rule a shape breaks. */
export type QualityProblem = 'too-thin' | 'piece-too-small' | 'too-narrow' | 'too-close' | 'bad-hole';

/**
 * The rule one solid piece breaks on its own, or null: a crumb next to the
 * other pieces, or too thin to cut. A crumb is also thin, so its size is
 * named first: that is the helpful reason.
 */
export const pieceProblem = (
  ring: Ring,
  total: number,
  pieces: number,
  limits: Quality = QUALITY,
): 'piece-too-small' | 'too-thin' | null => {
  const area = ringArea(ring.pts);
  const share = Math.max(limits.minPieceShare / pieces, limits.minPieceShareEach);
  if (pieces > 1 && area / total < share) return 'piece-too-small';
  if ((2 * area) / perimeter(ring.pts) < limits.minThickness) return 'too-thin';
  return null;
};

/**
 * The first fairness rule a shape breaks, or null if it's fair: no slivers,
 * crumbs or paper-thin rims.
 */
export const qualityProblem = (shape: Shape, limits: Quality = QUALITY): QualityProblem | null => {
  const total = shapeArea(shape);
  if (total < limits.minArea) return 'too-thin';

  const solids = shape.rings.filter((r) => !r.hole);
  const holes = shape.rings.filter((r) => r.hole);
  for (const ring of solids) {
    const problem = pieceProblem(ring, total, solids.length, limits);
    if (problem) return problem;
  }

  const xs = shape.rings.flatMap((r) => r.pts.map((p) => p[0]));
  const ys = shape.rings.flatMap((r) => r.pts.map((p) => p[1]));
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  if (Math.min(w, h) / Math.max(w, h) < limits.minAspect) return 'too-narrow';

  // Separate pieces must not overlap or nearly touch.
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i];
      const b = solids[j];
      if (a && b && !apart(a.pts, b.pts, limits.minGap)) return 'too-close';
    }
  }

  for (const [i, hole] of holes.entries()) {
    // A hole must sit wholly inside one piece, with a sturdy rim all round.
    const host = solids.find((solid) => hole.pts.every((p) => inside(p, solid.pts)));
    if (!host || gapBetween(hole.pts, host.pts) < limits.minRim) return 'bad-hole';
    // Holes must not overlap or nearly touch each other.
    for (const other of holes.slice(i + 1)) {
      if (!apart(hole.pts, other.pts, limits.minRim)) return 'bad-hole';
    }
  }
  return null;
};

/** Rejects shapes that would look absurd or be unfair: slivers, crumbs, paper-thin rims. */
export const isWellFormed = (shape: Shape, limits: Quality = QUALITY): boolean => qualityProblem(shape, limits) === null;
