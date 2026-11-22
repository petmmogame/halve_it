/**
 * Turns emoji artwork of things (animals, food, vehicles, buildings, objects)
 * into puzzle outlines by rendering each picture and tracing its silhouette.
 *
 * Usage: node <bundled emoji.mjs> <noto svg dir> <emoji-test.txt> <out.json> <report.json>
 * Needs Chrome and playwright-core (see render.ts).
 * Sources: Noto Emoji images (Apache 2.0), https://github.com/googlefonts/noto-emoji (2D/svg);
 * names and groups from Unicode's emoji-test.txt.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Outline, type Rejection, problemWith, slug } from './outline';
import { LEAVE_OUT, labelFor } from './emoji-curation';
import { openTracer } from './render';

/** Unicode subgroups of things with a recognisable outline (not religious places or symbols). */
const SUBGROUPS = new Set([
  'animal-mammal', 'animal-bird', 'animal-amphibian', 'animal-reptile', 'animal-marine', 'animal-bug',
  'plant-flower', 'plant-other', 'food-fruit', 'food-vegetable', 'food-prepared', 'food-asian', 'food-marine',
  'food-sweet', 'drink', 'dishware', 'place-building', 'place-other', 'transport-ground',
  'transport-water', 'transport-air', 'sky & weather', 'award-medal', 'sport', 'game', 'arts & crafts',
  'clothing', 'sound', 'music', 'musical-instrument', 'phone', 'computer', 'light & video', 'book-paper',
  'writing', 'office', 'lock', 'tool', 'science', 'medical', 'household', 'other-object', 'event',
  'hand-fingers-open', 'hand-fingers-partial', 'hand-single-finger', 'hand-fingers-closed', 'hands',
  'body-parts', 'face-costume', 'monkey-face', 'person-sport', 'person-activity',
]);

/**
 * One version of each: skin-tone variants ("thumbs up: light skin tone"),
 * man/woman copies ("woman surfing") and mirror images ("person running facing
 * right") repeat the plain one.
 */
const isVariant = (name: string): boolean =>
  name.includes(':') || /^(man|woman|men|women) /.test(name) || name.endsWith('facing right');

type Emoji = { file: string; name: string; subgroup: string };

/** Fully qualified emoji with their names and subgroups, keyed by Noto's file name. */
const readCatalogue = (path: string): Map<string, Emoji> => {
  const byFile = new Map<string, Emoji>();
  let subgroup = '';
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const group = line.match(/^# subgroup: (.+)$/);
    if (group) subgroup = group[1]?.trim() ?? '';
    const entry = line.match(/^([0-9A-F ]+?)\s*; fully-qualified\s*# \S+ E[\d.]+ (.+)$/);
    if (!entry) continue;
    const codes = (entry[1] ?? '').toLowerCase().split(' ').filter((c) => c !== 'fe0f');
    const file = `emoji_u${codes.join('_')}.svg`;
    byFile.set(file, { file, name: (entry[2] ?? '').trim(), subgroup });
  }
  return byFile;
};

const [svgDir = '', cataloguePath = '', outPath = '', reportPath = ''] = process.argv.slice(2);
const catalogue = readCatalogue(cataloguePath);
const wanted = readdirSync(svgDir)
  .map((file) => catalogue.get(file))
  .filter((e): e is Emoji => !!e && SUBGROUPS.has(e.subgroup) && !LEAVE_OUT.has(e.name) && !isVariant(e.name));

const tracer = await openTracer();
const outlines: Outline[] = [];
const rejected: Rejection[] = [];
for (const emoji of wanted) {
  const id = `object-${slug(emoji.name)}`;
  const name = labelFor(emoji.name);
  const rings = await tracer.trace(readFileSync(join(svgDir, emoji.file), 'utf8'));
  const problem = problemWith(rings);
  if (problem) rejected.push({ id, label: name, reason: problem });
  else outlines.push({ id, label: name, category: emoji.subgroup, rings });
}
await tracer.close();

writeFileSync(outPath, JSON.stringify(outlines));
writeFileSync(reportPath, JSON.stringify(rejected, null, 1));
console.log(`${wanted.length} emoji of things: ${outlines.length} kept, ${rejected.length} rejected`);
