export type Pt = readonly [number, number];

/** A closed outline. Holes subtract from the shape's area. */
export type Ring = { pts: Pt[]; hole: boolean };

/** A puzzle shape. `name` is set for recognisable silhouettes, e.g. "Australia". */
export type Shape = { kind: string; rings: Ring[]; name?: string };

/** A cut is the segment the player dragged: [x1, y1, x2, y2] in board units (0..100). */
export type Cut = [number, number, number, number];

export const ringArea = (pts: readonly Pt[]): number => {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (!a || !b) continue;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
};

/** Keeps the part of a polygon on the left of the directed line through the cut. */
const clipLeft = (pts: readonly Pt[], cut: Cut): Pt[] => {
  const [x1, y1, x2, y2] = cut;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const side = (p: Pt): number => dx * (p[1] - y1) - dy * (p[0] - x1);
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const next = pts[(i + 1) % pts.length];
    if (!cur || !next) continue;
    const sc = side(cur);
    const sn = side(next);
    if (sc >= 0) out.push(cur);
    if ((sc > 0 && sn < 0) || (sc < 0 && sn > 0)) {
      const t = sc / (sc - sn);
      out.push([cur[0] + (next[0] - cur[0]) * t, cur[1] + (next[1] - cur[1]) * t]);
    }
  }
  return out;
};

export const shapeArea = (shape: Shape): number =>
  shape.rings.reduce((sum, r) => sum + (r.hole ? -1 : 1) * ringArea(r.pts), 0);

/** Percentage (0..100) of the shape's area lying on the left of the cut line. */
export const leftShare = (shape: Shape, cut: Cut): number => {
  const total = shapeArea(shape);
  if (total <= 0) return 0;
  const left = shape.rings.reduce(
    (sum, r) => sum + (r.hole ? -1 : 1) * ringArea(clipLeft(r.pts, cut)),
    0
  );
  return Math.min(100, Math.max(0, (left / total) * 100));
};

/**
 * A cut at the given angle (radians) leaving `target` percent of the shape on
 * its left. With the default of 50, the cut splits the shape exactly in half.
 */
export const halvingCut = (shape: Shape, angle: number, target = 50): Cut => {
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  // Slide a line along its normal until the left side holds the target share.
  const at = (offset: number): Cut => {
    const cx = 50 - uy * offset;
    const cy = 50 + ux * offset;
    return [cx - ux * 60, cy - uy * 60, cx + ux * 60, cy + uy * 60];
  };
  let lo = -60;
  let hi = 60;
  const rising = leftShare(shape, at(hi)) > leftShare(shape, at(lo));
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (leftShare(shape, at(mid)) < target === rising) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2);
};

export const cutLength = (cut: Cut): number =>
  Math.hypot(cut[2] - cut[0], cut[3] - cut[1]);

/** The cut line stretched far past the board in both directions. */
export const extendCut = (cut: Cut, by = 300): Cut => {
  const len = cutLength(cut) || 1;
  const ux = (cut[2] - cut[0]) / len;
  const uy = (cut[3] - cut[1]) / len;
  return [cut[0] - ux * by, cut[1] - uy * by, cut[2] + ux * by, cut[3] + uy * by];
};

export const isCut = (value: unknown): value is Cut =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n) && n > -500 && n < 600);

/** A cut must leave at least this percentage on each side to count as cutting the shape. */
const MISS_MARGIN = 0.5;

/**
 * The share of a shape left of a cut, rounded to one decimal place as scores
 * are shown, or null when the value isn't a usable cut or misses the shape.
 * The board and the server both use this, so they agree on what counts.
 */
export const cutShare = (shape: Shape, cut: unknown): number | null => {
  if (!isCut(cut) || cutLength(cut) < 1) return null;
  const share = leftShare(shape, cut);
  if (share < MISS_MARGIN || share > 100 - MISS_MARGIN) return null;
  return Math.round(share * 10) / 10;
};

const isPt = (value: unknown): value is Pt =>
  Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n));

const isRing = (value: unknown): value is Ring =>
  typeof value === 'object' &&
  value !== null &&
  'hole' in value &&
  typeof value.hole === 'boolean' &&
  'pts' in value &&
  Array.isArray(value.pts) &&
  value.pts.every(isPt);

export const isShape = (value: unknown): value is Shape =>
  typeof value === 'object' &&
  value !== null &&
  'kind' in value &&
  typeof value.kind === 'string' &&
  'rings' in value &&
  Array.isArray(value.rings) &&
  value.rings.every(isRing);

/** A copy with points rounded to 0.1, for a preview that is only drawn, never scored. */
export const roundedShape = (shape: Shape): Shape => ({
  ...shape,
  rings: shape.rings.map((ring) => ({
    ...ring,
    pts: ring.pts.map(([x, y]): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]),
  })),
});

export const shapePath = (shape: Shape): string =>
  shape.rings
    .map((r) => `M${r.pts.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`)
    .join('');
