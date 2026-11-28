import type { Ring } from '../../src/shared/geometry';
import outlines from '../../src/shared/outlines.json';

/** A pool outline's rings, `size` across, tilted and centred at (x, y). */
export const placeOutline = (id: string, x: number, y: number, size: number, tilt: number): Ring[] => {
  const found = outlines.find((o) => o.id === id);
  if (!found) throw new Error(`No outline "${id}" in outlines.json`);
  const pts = found.rings.flatMap((r) => r.pts);
  const xs = pts.map((p) => p[0] ?? 0);
  const ys = pts.map((p) => p[1] ?? 0);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  return found.rings.map((ring) => ({
    hole: ring.hole,
    pts: ring.pts.map((p) => {
      const px = (((p[0] ?? 0) - mx) / span) * size;
      const py = (((p[1] ?? 0) - my) / span) * size;
      return [x + px * c - py * s, y + px * s + py * c];
    }),
  }));
};
