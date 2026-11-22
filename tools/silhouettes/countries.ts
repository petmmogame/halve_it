/**
 * Turns the Natural Earth outlines (public domain) of the few countries every
 * player recognises at a glance into puzzle outlines.
 *
 * Usage: node <bundled countries.mjs> <countries.geojson> <out.json>
 * Source: https://github.com/nvkelso/natural-earth-vector (v5.1.2, 1:50m admin 0)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { Pt } from '../../src/shared/geometry';
import { type Outline, type Piece, keepPieces, problemWith, slug, toRings } from './outline';

type LonLat = [number, number];
type Polygon = LonLat[][];
type Feature = {
  properties: Record<string, unknown>;
  geometry: { type: 'Polygon'; coordinates: Polygon } | { type: 'MultiPolygon'; coordinates: Polygon[] } | null;
};

/** Natural Earth's name → the label players see ("It's the USA"). */
const COUNTRIES: Record<string, string> = {
  'United States of America': 'the USA',
  Australia: 'Australia',
};

const polygonsOf = (feature: Feature): Polygon[] => {
  const geometry = feature.geometry;
  if (!geometry) return [];
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
};

/** Flat map around the shape's own middle latitude, y pointing down, so it looks as on a map. */
const project = (polygons: Polygon[]): Piece[] => {
  const lons = polygons.flatMap((p) => p.flatMap((ring) => ring.map((c) => c[0])));
  // A shape crossing the 180° line (the Aleutians) is joined up on one side.
  const wraps = Math.max(...lons) - Math.min(...lons) > 180;
  const lats = polygons.flatMap((p) => p.flatMap((ring) => ring.map((c) => c[1])));
  const midLat = ((Math.max(...lats) + Math.min(...lats)) / 2) * (Math.PI / 180);
  return polygons.map((p) =>
    p.map((ring) =>
      ring.slice(0, -1).map(([lon, lat]): Pt => [(wraps && lon < 0 ? lon + 360 : lon) * Math.cos(midLat), -lat])
    )
  );
};

const [countriesPath = '', outPath = ''] = process.argv.slice(2);
const features: Feature[] = JSON.parse(readFileSync(countriesPath, 'utf8')).features;

const outlines: Outline[] = [];
for (const [name, label] of Object.entries(COUNTRIES)) {
  const feature = features.find((f) => f.properties.NAME_EN === name);
  if (!feature) throw new Error(`${name} is not in ${countriesPath}`);
  const rings = toRings(keepPieces(project(polygonsOf(feature))));
  const problem = problemWith(rings);
  if (problem) throw new Error(`${name}: ${problem}`);
  outlines.push({ id: `country-${slug(name)}`, label, category: 'country', rings });
}

writeFileSync(outPath, JSON.stringify(outlines));
console.log(`${outlines.length} countries`);
