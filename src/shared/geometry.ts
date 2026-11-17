export type Pt = readonly [number, number];

/** A closed outline. Holes subtract from the shape's area. */
export type Ring = { pts: Pt[]; hole: boolean };

export type Shape = { kind: string; rings: Ring[] };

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

export const shapePath = (shape: Shape): string =>
  shape.rings
    .map((r) => `M${r.pts.map((p) => `${p[0]} ${p[1]}`).join('L')}Z`)
    .join('');
