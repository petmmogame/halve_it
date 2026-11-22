/**
 * Traces the silhouette of a rendered picture: every pixel that isn't
 * background, with all inner holes filled, outlined as polygons. Works for any
 * artwork however it's drawn (gradients, strokes, overlapping parts).
 */
import type { Pt } from '../../src/shared/geometry';
import type { Piece } from './outline';

/** Marks pixels reachable from the border through empty pixels: the outside. */
const outside = (filled: Uint8Array, size: number): Uint8Array => {
  const seen = new Uint8Array(size * size);
  const stack: number[] = [];
  for (let i = 0; i < size; i++) {
    stack.push(i, (size - 1) * size + i, i * size, i * size + size - 1);
  }
  while (stack.length) {
    const k = stack.pop() ?? 0;
    if (seen[k] || filled[k]) continue;
    seen[k] = 1;
    const x = k % size;
    const y = (k - x) / size;
    if (x > 0) stack.push(k - 1);
    if (x < size - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - size);
    if (y < size - 1) stack.push(k + size);
  }
  return seen;
};

/**
 * Follows the pixel edges between the silhouette and the outside, with the
 * silhouette on the right, chaining them into closed loops (one per piece).
 */
const loops = (solid: (x: number, y: number) => boolean, size: number): Pt[][] => {
  const next = new Map<string, string[]>();
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const key = `${ax},${ay}`;
    next.set(key, [...(next.get(key) ?? []), `${bx},${by}`]);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!solid(x, y)) continue;
      if (!solid(x, y - 1)) add(x, y, x + 1, y);
      if (!solid(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!solid(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!solid(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  const found: Pt[][] = [];
  for (const start of [...next.keys()]) {
    while ((next.get(start)?.length ?? 0) > 0) {
      const loop: Pt[] = [];
      let at = start;
      for (;;) {
        const outs = next.get(at);
        const to = outs?.pop();
        if (!to) break;
        const [x, y] = at.split(',').map(Number);
        loop.push([x ?? 0, y ?? 0]);
        at = to;
        if (at === start) break;
      }
      if (loop.length > 2) found.push(loop);
    }
  }
  return found;
};

/** Drops points in the middle of straight runs, which pixel edges are full of. */
const corners = (pts: Pt[]): Pt[] =>
  pts.filter((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length] as Pt;
    const b = pts[(i + 1) % pts.length] as Pt;
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
  });

/** The silhouette's pieces (outer outlines only, holes filled) from an alpha mask. */
export const silhouettePieces = (alpha: Uint8Array, size: number, threshold = 40): Piece[] => {
  const filled = alpha.map((a) => (a >= threshold ? 1 : 0));
  const out = outside(filled, size);
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < size && y < size && out[y * size + x] === 0;
  return loops(solid, size).map((loop) => [corners(loop)]);
};
