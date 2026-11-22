/**
 * Turns Natural Earth country and state outlines (public domain) into puzzle
 * outlines, keeping only those that make fair, recognisable shapes.
 *
 * Usage: node <bundled countries.mjs> <countries.geojson> <states.geojson> <out.json> <report.json>
 * Source: https://github.com/nvkelso/natural-earth-vector (v5.1.2, 1:50m)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { type Pt, type Ring, ringArea } from '../../src/shared/geometry';
import { OUTLINE_QUALITY, fit, isWellFormed } from '../../src/shared/shapes';

type LonLat = [number, number];
type Polygon = LonLat[][];
type Feature = {
  properties: Record<string, unknown>;
  geometry: { type: 'Polygon'; coordinates: Polygon } | { type: 'MultiPolygon'; coordinates: Polygon[] } | null;
};
type Outline = { id: string; label: string; category: 'country' | 'region'; rings: Ring[] };
type Rejection = { id: string; label: string; reason: string };

/**
 * Left out: places whose borders are disputed, so any outline takes a side,
 * and Antarctica, which a flat map stretches beyond recognition.
 */
const LEFT_OUT = new Set([
  'India', 'Pakistan', 'China', 'Taiwan', 'Israel', 'Palestine', 'Morocco', 'Western Sahara', 'Kosovo',
  'Serbia', 'Cyprus', 'Northern Cyprus', 'Somaliland', 'Somalia', 'Ukraine', 'Russia', 'Georgia',
  'Azerbaijan', 'Armenia', 'Moldova', 'Sudan', 'South Sudan', 'Antarctica', 'Siachen Glacier',
  'Bir Tawil', 'Brazilian Island', 'Southern Patagonian Ice Field',
]);

/** States and provinces taken from these countries: the best known around the world. */
const REGION_COUNTRIES = new Set(['United States of America', 'Canada', 'Australia']);

const MAX_PIECES = 3;
/**
 * Outlines with less detail than this are crude polygons at this map scale
 * (tiny islands) or plain rectangles (Colorado), which read as nothing.
 */
const MIN_POINTS = 20;
/** Outlines are simplified until each ring has at most this many points. */
const MAX_POINTS = 80;

const polygonsOf = (feature: Feature): Polygon[] => {
  const geometry = feature.geometry;
  if (!geometry) return [];
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
};

/** Flat map around the shape's own middle latitude, y pointing down, so it looks as on a map. */
const project = (polygons: Polygon[]): Pt[][][] => {
  const lons = polygons.flatMap((p) => p.flatMap((ring) => ring.map((c) => c[0])));
  // A shape crossing the 180° line (Fiji, Alaska) is joined up on one side.
  const wraps = Math.max(...lons) - Math.min(...lons) > 180;
  const lats = polygons.flatMap((p) => p.flatMap((ring) => ring.map((c) => c[1])));
  const midLat = ((Math.max(...lats) + Math.min(...lats)) / 2) * (Math.PI / 180);
  return polygons.map((p) =>
    p.map((ring) =>
      ring.slice(0, -1).map(([lon, lat]): Pt => [(wraps && lon < 0 ? lon + 360 : lon) * Math.cos(midLat), -lat])
    )
  );
};

const bounds = (pts: readonly Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

/**
 * The main landmass plus nearby islands big enough to be fair pieces. Far-off
 * parts (Alaska, French Guiana) and crumbs are dropped.
 */
const keepPieces = (polygons: Pt[][][]): Pt[][][] => {
  const sorted = [...polygons].sort((a, b) => ringArea(b[0] ?? []) - ringArea(a[0] ?? []));
  const main = sorted[0];
  if (!main?.[0]) return [];
  const box = bounds(main[0]);
  const size = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const near = sorted.filter((polygon) => {
    const b = bounds(polygon[0] ?? []);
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

/** Scales to the unit box (-1..1 on the longer side) and simplifies to at most MAX_POINTS per ring. */
const toRings = (pieces: Pt[][][]): Ring[] => {
  const all = pieces.flatMap((p) => p[0] ?? []);
  const box = bounds(all);
  const half = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 2;
  const cx = (box.minX + box.maxX) / 2;
  const cy = (box.minY + box.maxY) / 2;
  const unit = (pts: Pt[]): Pt[] => pts.map((p): Pt => [(p[0] - cx) / half, (p[1] - cy) / half]);
  const rings: Ring[] = [];
  for (const [outer = [], ...holes] of pieces) {
    rings.push({ hole: false, pts: unit(outer) });
    // Lakes and enclaves count as holes only when big enough to matter (Lesotho in South Africa).
    for (const hole of holes) {
      if (ringArea(hole) / ringArea(outer) >= 0.03) rings.push({ hole: true, pts: unit(hole) });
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
const problemWith = (rings: Ring[]): string | null => {
  const points = rings.filter((r) => !r.hole).reduce((sum, r) => sum + r.pts.length, 0);
  if (points < MIN_POINTS) return 'too little detail to recognise';
  return isWellFormed({ kind: 'silhouette', rings: fit(rings, 0) }, OUTLINE_QUALITY) ? null : 'fails the fairness check (too thin, long or split)';
};

const slug = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

const [countriesPath = '', statesPath = '', outPath = '', reportPath = ''] = process.argv.slice(2);
const read = (path: string): Feature[] => JSON.parse(readFileSync(path, 'utf8')).features;

const candidates = [
  ...read(countriesPath)
    .filter((f) => !LEFT_OUT.has(text(f.properties.NAME_EN)) && !LEFT_OUT.has(text(f.properties.ADMIN)))
    .map((f) => ({ label: text(f.properties.NAME_EN) || text(f.properties.ADMIN), category: 'country' as const, f })),
  ...read(statesPath)
    .filter((f) => REGION_COUNTRIES.has(text(f.properties.admin)))
    .map((f) => ({ label: text(f.properties.name_en) || text(f.properties.name), category: 'region' as const, f })),
];

const outlines: Outline[] = [];
const rejected: Rejection[] = [];
for (const { label, category, f } of candidates) {
  const id = `${category}-${slug(label)}`;
  const rings = toRings(keepPieces(project(polygonsOf(f))));
  const problem = rings.length ? problemWith(rings) : 'no outline';
  if (problem) rejected.push({ id, label, reason: problem });
  else if (outlines.some((o) => o.id === id)) rejected.push({ id, label, reason: 'duplicate name' });
  else outlines.push({ id, label, category, rings });
}

writeFileSync(outPath, JSON.stringify(outlines));
writeFileSync(reportPath, JSON.stringify(rejected, null, 1));
console.log(`${outlines.length} outlines kept, ${rejected.length} rejected`);
