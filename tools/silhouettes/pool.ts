/**
 * Builds the final pool of outlines: drops shapes that are basically a plain
 * disc or box (a coin, a phone), then keeps only the first of every group of
 * look-alikes, so no two outlines in the pool feel like the same shape.
 *
 * Each outline in the pool also lists the others similar enough that they
 * shouldn't share a day, so the generator never puts them side by side.
 *
 * Usage: node <bundled pool.mjs> <out.json> <report.json> <outlines.json>...
 * Inputs are read in order, and earlier outlines win their look-alike groups.
 * The pool is written to src/shared/outlines.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { type Pt } from '../../src/shared/geometry';
import { fit } from '../../src/shared/quality';
import { ALIKE, type Outline, type Rejection, bounds, overlap, raster } from './outline';

/** At least this alike to a plain ellipse or box, an outline reads as nothing in particular. */
const PLAIN = 0.9;
/** At least this alike, two outlines in the pool must not appear on the same day. */
const SAME_DAY = 0.75;
const GRID = 48;

/** Rasters of the ellipse and the box filling the outline's own bounding box on the board. */
const plainShapes = (outline: Outline): boolean[][] => {
  const box = bounds(fit(outline.rings, 0).flatMap((r) => r.pts));
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const rx = (box.maxX - box.minX) / 2;
  const ry = (box.maxY - box.minY) / 2;
  const cell = (k: number): Pt => [((k % GRID) + 0.5) * (100 / GRID), (Math.floor(k / GRID) + 0.5) * (100 / GRID)];
  const ellipse = Array.from({ length: GRID * GRID }, (_, k) => {
    const [x, y] = cell(k);
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  });
  const rectangle = Array.from({ length: GRID * GRID }, (_, k) => {
    const [x, y] = cell(k);
    return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
  });
  return [ellipse, rectangle];
};

const [outPath = '', reportPath = '', ...inputs] = process.argv.slice(2);
const candidates: Outline[] = inputs.flatMap((path) => JSON.parse(readFileSync(path, 'utf8')));

const kept: { outline: Outline; cells: boolean[] }[] = [];
const dropped: Rejection[] = [];
for (const outline of candidates) {
  const cells = raster(outline.rings);
  const plainness = Math.max(...plainShapes(outline).map((plain) => overlap(cells, plain)));
  if (plainness >= PLAIN) {
    dropped.push({ id: outline.id, label: outline.label, reason: 'a plain disc or box' });
    continue;
  }
  const twin = kept.find((k) => overlap(cells, k.cells) >= ALIKE);
  if (twin) {
    dropped.push({ id: outline.id, label: outline.label, reason: `looks like ${twin.outline.label}` });
    continue;
  }
  kept.push({ outline, cells });
}

const pool = kept.map(({ outline, cells }) => ({
  ...outline,
  alike: kept.filter((k) => k.outline !== outline && overlap(cells, k.cells) >= SAME_DAY).map((k) => k.outline.id),
}));
writeFileSync(outPath, `${JSON.stringify(pool)}\n`);
writeFileSync(reportPath, JSON.stringify(dropped, null, 1));
const pairs = pool.reduce((sum, o) => sum + o.alike.length, 0) / 2;
console.log(`${candidates.length} candidates: ${kept.length} in the pool, ${dropped.length} dropped, ${pairs} same-day look-alike pairs`);
