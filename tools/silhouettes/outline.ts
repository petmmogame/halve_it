/**
 * Shared steps for turning source drawings (map outlines, icons) into puzzle
 * outlines: choose fair pieces, simplify, scale to the unit box and check.
 */
import { type Pt, type Ring, ringArea } from '../../src/shared/geometry';
import { OUTLINE_QUALITY, fit, isWellFormed } from '../../src/shared/quality';

export type Outline = { id: string; label: string; category: string; rings: Ring[] };
export type Rejection = { id: string; label: string; reason: string };

/** A piece is an outer ring followed by any holes inside it. */
export type Piece = Pt[][];

const MAX_PIECES = 3;
/** Outlines with less detail than this read as plain polygons, not as anything. */
const MIN_POINTS = 20;
/** Outlines are simplified until each ring has at most this many points. */
const MAX_POINTS = 80;
/** Holes smaller than this share of their piece are filled in: too small to cut around fairly. */
const MIN_HOLE_SHARE = 0.03;

export const bounds = (pts: readonly Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

/**
 * The biggest piece plus nearby pieces big enough to be fair. Far-off parts
 * (Alaska) and crumbs are dropped.
 */
export const keepPieces = (pieces: Piece[]): Piece[] => {
  const sorted = [...pieces].sort((a, b) => ringArea(b[0] ?? []) - ringArea(a[0] ?? []));
  const main = sorted[0];
  if (!main?.[0]) return [];
  const box = bounds(main[0]);
  const size = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const near = sorted.filter((piece) => {
    const b = bounds(piece[0] ?? []);
    const dx = Math.max(0, box.minX - b.maxX, b.minX - box.maxX);
    const dy = Math.max(0, box.minY - b.maxY, b.minY - box.maxY);
    return Math.hypot(dx, dy) < size * 0.12;
  });
  let kept = near.slice(0, MAX_PIECES);
  // Drop the smallest piece until every piece holds a fair share of the whole.
  while (kept.length > 1) {
    const total = kept.reduce((sum, p) => sum + ringArea(p[0] ?? []), 0);
    const smallest = kept[kept.length - 1]?.[0] ?? [];
    if (ringArea(smallest) / total >= 0.45 / kept.length) break;
    kept = kept.slice(0, -1);
  }
  return kept;
};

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
const simplifyRing = (pts: Pt[], tolerance: number): Pt[] => {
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

/** Scales to the unit box (-1..1 on the longer side) and simplifies each ring to at most MAX_POINTS. */
export const toRings = (pieces: Piece[]): Ring[] => {
  const box = bounds(pieces.flatMap((p) => p[0] ?? []));
  const half = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2;
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const unit = (pts: Pt[]): Pt[] => pts.map((p): Pt => [(p[0] - cx) / half, (p[1] - cy) / half]);
  const rings: Ring[] = [];
  for (const [outer = [], ...holes] of pieces) {
    rings.push({ hole: false, pts: unit(outer) });
    for (const hole of holes) {
      if (ringArea(hole) / ringArea(outer) >= MIN_HOLE_SHARE) rings.push({ hole: true, pts: unit(hole) });
    }
  }
  return rings.map((ring) => {
    let tolerance = 0.004;
    let pts = simplifyRing(ring.pts, tolerance);
    while (pts.length > MAX_POINTS) {
      tolerance *= 1.25;
      pts = simplifyRing(ring.pts, tolerance);
    }
    const round = (n: number): number => Math.round(n * 1000) / 1000;
    return { hole: ring.hole, pts: pts.map((p): Pt => [round(p[0]), round(p[1])]) };
  });
};

/** Why an outline can't be used, or null if it can. */
export const problemWith = (rings: Ring[]): string | null => {
  if (!rings.length) return 'no outline';
  const points = rings.filter((r) => !r.hole).reduce((sum, r) => sum + r.pts.length, 0);
  if (points < MIN_POINTS) return 'too little detail to recognise';
  const fair = isWellFormed({ kind: 'silhouette', rings: fit(rings, 0) }, OUTLINE_QUALITY);
  return fair ? null : 'fails the fairness check (too thin, long, split or holed)';
};

export const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/* ---------------------------------------------------------------- */
/* Comparing outlines                                                */
/* ---------------------------------------------------------------- */

const GRID = 48;

export const inside = (p: Pt, ring: readonly Pt[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as Pt;
    const b = ring[j] as Pt;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Which cells of a grid over the board an outline covers, as it sits on the board. */
export const raster = (rings: Ring[]): boolean[] => {
  const board = fit(rings, 0);
  return Array.from({ length: GRID * GRID }, (_, k) => {
    const p: Pt = [((k % GRID) + 0.5) * (100 / GRID), (Math.floor(k / GRID) + 0.5) * (100 / GRID)];
    return board.filter((r) => inside(p, r.pts)).length % 2 === 1;
  });
};

/** How alike two rasters are: shared cells ÷ cells either covers. */
export const overlap = (a: boolean[], b: boolean[]): number => {
  let both = 0;
  let either = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] && b[k]) both++;
    if (a[k] || b[k]) either++;
  }
  return either ? both / either : 0;
};

/** Pairs at least this alike would feel like the same shape to a player. */
export const ALIKE = 0.86;
