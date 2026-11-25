/**
 * Turning a player's freehand drawing into a fair puzzle shape. A drawing is
 * any number of loops: each is closed automatically, loops that overlap merge,
 * and where a line crosses itself only the outer outline counts. The drawing
 * screen uses this for instant feedback; the server runs it again on the same
 * loops, so a challenge can only ever hold shapes that pass.
 */
import { type Pt, type Ring, type Shape, ringArea, shapeArea } from './geometry';
import { OUTLINE_QUALITY, type Quality, type QualityProblem, fit, pieceProblem, qualityProblem } from './quality';
import { outerOutlines } from './trace';

export const SHAPES_PER_CHALLENGE = 5;
/** Limits on what one shape's drawing may hold, so a request stays small. */
export const MAX_LOOPS = 30;
export const MAX_LOOP_POINTS = 400;
/** Each outline is simplified to at most this many points. */
const MAX_OUTLINE_POINTS = 64;
/** Drawings smaller than this across (board units) are too small to read as a shape. */
const MIN_SPAN = 12;
/** Pieces smaller than this (square board units) are stray specks, and are dropped. */
const MIN_PIECE_AREA = 2;
/** Loops are filled onto a grid this many cells across the 100-unit board. */
const GRID = 300;
const CELL = 100 / GRID;

/** Every separate piece of a drawing must hold at least this share of its area. */
const MIN_PIECE_SHARE = 0.06;
/**
 * Drawings follow the outline limits, except that pieces may sit as close as
 * the player likes, each piece needs only 6% of the area, however many, and
 * pieces may be a little thinner (5 rather than 6): hand-drawn strips that
 * look substantial were refused.
 */
const DRAWING_QUALITY: Quality = {
  ...OUTLINE_QUALITY,
  minThickness: 5,
  minGap: 0,
  minPieceShare: 0,
  minPieceShareEach: MIN_PIECE_SHARE,
};

export type DrawingProblem = 'too-small' | QualityProblem;

export type Drawing = {
  /** The outline as drawn, in board units, for showing on the mat while drawing. */
  outline: Ring[];
  /** The puzzle shape, centred and sized like every other; null until the drawing is fair. */
  shape: Shape | null;
  problem: DrawingProblem | null;
  /** Which outline pieces are too small or too thin, so the mat can point them out. */
  badPieces: number[];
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

/** Simplifies until at most `limit` points remain, starting from `tolerance`. */
const simplifyTo = (pts: Pt[], tolerance: number, limit: number): Pt[] => {
  let t = tolerance;
  let out = simplifyRing(pts, t);
  while (out.length > limit) {
    t *= 1.3;
    out = simplifyRing(pts, t);
  }
  return out;
};

const round = (n: number): number => Math.round(n * 10) / 10;
const onBoard = (p: Pt): Pt => [Math.min(100, Math.max(0, p[0])), Math.min(100, Math.max(0, p[1]))];

/**
 * A loop as the finger drew it, tidied before it's kept or sent: on the board,
 * rounded, and without the jitter between points that changes nothing visible.
 */
export const tidyLoop = (drawn: readonly Pt[]): Pt[] =>
  simplifyTo(drawn.map(onBoard), 0.25, MAX_LOOP_POINTS).map((p): Pt => [round(p[0]), round(p[1])]);

/**
 * A shape's loops with one more drawn, tidied, exactly as the server will
 * accept them: a stroke that tidies to a line (fewer than 3 points) encloses
 * nothing and is dropped, and nothing is added past the loop limit.
 */
export const addLoop = (loops: readonly Pt[][], drawn: readonly Pt[]): Pt[][] => {
  const loop = tidyLoop(drawn);
  return loop.length < 3 || loops.length >= MAX_LOOPS ? [...loops] : [...loops, loop];
};

/**
 * Fills each closed loop onto the grid. Inside means the loop winds round the
 * cell at least once, so a loop that crosses itself still fills everything it
 * encircles; loops that overlap simply merge.
 */
const fillLoops = (loops: readonly (readonly Pt[])[]): Uint8Array => {
  const filled = new Uint8Array(GRID * GRID);
  for (const loop of loops) {
    const n = loop.length;
    if (n < 3) continue;
    for (let row = 0; row < GRID; row++) {
      const y = (row + 0.5) * CELL;
      const crossings: [x: number, winding: number][] = [];
      for (let i = 0; i < n; i++) {
        const a = onBoard(loop[i] as Pt);
        const b = onBoard(loop[(i + 1) % n] as Pt);
        if (a[1] <= y === b[1] <= y) continue;
        crossings.push([a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), b[1] > a[1] ? 1 : -1]);
      }
      crossings.sort((p, q) => p[0] - q[0]);
      let winding = 0;
      for (let j = 0; j < crossings.length - 1; j++) {
        winding += crossings[j]?.[1] ?? 0;
        if (winding === 0) continue;
        const from = Math.ceil((crossings[j]?.[0] ?? 0) / CELL - 0.5);
        const to = Math.floor((crossings[j + 1]?.[0] ?? 0) / CELL - 0.5);
        for (let col = Math.max(0, from); col <= Math.min(GRID - 1, to); col++) filled[row * GRID + col] = 1;
      }
    }
  }
  return filled;
};

const everyPiece = (outline: Ring[]): number[] => outline.map((_, i) => i);

/** The puzzle shape a player's loops make, and whether it's fair to play. */
export const drawingFromLoops = (loops: readonly (readonly Pt[])[]): Drawing => {
  const outline: Ring[] = outerOutlines(fillLoops(loops), GRID)
    .map((cells) => cells.map((p): Pt => [p[0] * CELL, p[1] * CELL]))
    .filter((pts) => ringArea(pts) >= MIN_PIECE_AREA)
    .map((pts) => ({ hole: false, pts: simplifyTo(pts, 0.5, MAX_OUTLINE_POINTS) }));
  if (outline.length === 0) return { outline, shape: null, problem: 'too-small', badPieces: [] };

  const all = outline.flatMap((r) => r.pts);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (span < MIN_SPAN) return { outline, shape: null, problem: 'too-small', badPieces: everyPiece(outline) };

  const shape: Shape = { kind: 'drawn', rings: fit(outline, 0) };
  const problem = qualityProblem(shape, DRAWING_QUALITY);
  if (!problem) return { outline, shape, problem: null, badPieces: [] };
  // The fitted rings keep the outline's order, so their indexes name the pieces on the mat.
  const total = shapeArea(shape);
  const badPieces = shape.rings.flatMap((ring, i) =>
    pieceProblem(ring, total, shape.rings.length, DRAWING_QUALITY) ? [i] : [],
  );
  // No one piece to blame (too little area in all, or too long and narrow): the whole drawing is.
  return { outline, shape: null, problem, badPieces: badPieces.length > 0 ? badPieces : everyPiece(outline) };
};
