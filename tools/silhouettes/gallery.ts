/**
 * Renders every outline as it will sit on the board, for checking by eye, and
 * flags pairs so alike that a player would think they'd seen the same shape.
 *
 * Usage: node <bundled gallery.mjs> <out.html> <outlines.json>...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { type Pt, type Ring, shapePath } from '../../src/shared/geometry';
import { fit } from '../../src/shared/shapes';

type Outline = { id: string; label: string; category: string; rings: Ring[] };

/** Pairs whose shapes overlap at least this much (intersection ÷ union) are flagged as alike. */
const ALIKE = 0.86;
const GRID = 48;

const inside = (p: Pt, ring: readonly Pt[]): boolean => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i] as Pt;
    const b = ring[j] as Pt;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/** Which cells of a grid over the board the shape covers. */
const raster = (rings: Ring[]): boolean[] =>
  Array.from({ length: GRID * GRID }, (_, k) => {
    const p: Pt = [((k % GRID) + 0.5) * (100 / GRID), (Math.floor(k / GRID) + 0.5) * (100 / GRID)];
    return rings.filter((r) => inside(p, r.pts)).length % 2 === 1;
  });

const overlap = (a: boolean[], b: boolean[]): number => {
  let both = 0;
  let either = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] && b[k]) both++;
    if (a[k] || b[k]) either++;
  }
  return either ? both / either : 0;
};

const [outPath = 'gallery.html', ...inputs] = process.argv.slice(2);
const outlines: Outline[] = inputs.flatMap((path) => JSON.parse(readFileSync(path, 'utf8')));
const placed = outlines.map((o) => ({ ...o, board: fit(o.rings, 0) }));
const cells = placed.map((o) => raster(o.board));

const alike = new Map<string, string[]>();
for (let i = 0; i < placed.length; i++) {
  for (let j = i + 1; j < placed.length; j++) {
    const score = overlap(cells[i] ?? [], cells[j] ?? []);
    if (score < ALIKE) continue;
    const a = placed[i];
    const b = placed[j];
    if (!a || !b) continue;
    alike.set(a.id, [...(alike.get(a.id) ?? []), `${b.label} ${Math.round(score * 100)}%`]);
    alike.set(b.id, [...(alike.get(b.id) ?? []), `${a.label} ${Math.round(score * 100)}%`]);
  }
}

const escape = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const card = (o: (typeof placed)[number]): string => {
  const twins = alike.get(o.id);
  const points = o.rings.reduce((sum, r) => sum + r.pts.length, 0);
  return `<figure class="${twins ? 'twin' : ''}">
  <svg viewBox="0 0 100 100"><path d="${shapePath({ kind: 'outline', rings: o.board })}" fill-rule="evenodd"/></svg>
  <figcaption><b>${escape(o.label)}</b><span>${o.category} · ${points} pts</span>${
    twins ? `<em>Looks like ${escape(twins.join(', '))}</em>` : ''
  }</figcaption>
</figure>`;
};

const categories = [...new Set(placed.map((o) => o.category))];
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Outline Gallery</title>
<style>
  :root { --bg: #0f2a26; --card: #173a34; --ink: #f4ead8; --sand: #efd9b4; --warn: #ff8a6b; }
  body { margin: 0; padding: 16px; background: var(--bg); color: var(--ink); font: 13px/1.35 system-ui, sans-serif; }
  h1 { font-size: 20px; margin: 4px 0 6px; } h2 { font-size: 16px; margin: 22px 0 8px; text-transform: capitalize; }
  p { margin: 0 0 8px; opacity: 0.8; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 10px; }
  figure { margin: 0; padding: 8px; background: var(--card); border-radius: 10px; border: 2px solid transparent; }
  figure.twin { border-color: var(--warn); }
  svg { display: block; width: 100%; aspect-ratio: 1; }
  path { fill: var(--sand); }
  figcaption { display: grid; gap: 2px; margin-top: 4px; }
  figcaption span { opacity: 0.6; font-size: 11px; }
  figcaption em { color: var(--warn); font-style: normal; font-size: 11px; }
</style></head><body>
<h1>Outline gallery: ${placed.length} outlines</h1>
<p>Each outline as it sits on the board. Orange borders mark pairs so alike (≥ ${Math.round(ALIKE * 100)}% overlap) that one of each pair should probably go.</p>
${categories
  .map((c) => {
    const group = placed.filter((o) => o.category === c).sort((a, b) => a.label.localeCompare(b.label));
    return `<h2>${c} (${group.length})</h2><div class="grid">${group.map(card).join('\n')}</div>`;
  })
  .join('\n')}
</body></html>`;

writeFileSync(outPath, html);
console.log(`${placed.length} outlines, ${alike.size} flagged as alike`);
