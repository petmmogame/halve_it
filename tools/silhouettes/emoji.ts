/**
 * Turns emoji artwork of things (animals, food, vehicles, buildings, objects)
 * into puzzle outlines by rendering each picture and tracing its silhouette.
 *
 * Usage: node <bundled emoji.mjs> <noto svg dir> <emoji-test.txt> <out.json> <report.json>
 * Needs Chrome and playwright-core (throwaway tooling, not a project dependency).
 * Sources: Noto Emoji images (Apache 2.0), https://github.com/googlefonts/noto-emoji (2D/svg);
 * names and groups from Unicode's emoji-test.txt.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { type Outline, type Rejection, keepPieces, problemWith, slug, toRings } from './outline';
import { LEAVE_OUT, labelFor } from './emoji-curation';
import { silhouettePieces } from './trace';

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

const RENDER_SIZE = 384;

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

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage();
await page.setContent('<canvas width="384" height="384"></canvas>');

/** Renders an SVG and returns its alpha channel, one byte per pixel. */
const alphaOf = async (svg: string): Promise<Uint8Array> => {
  const bytes: number[] = await page.evaluate(async ({ markup, size }) => {
    const img = new Image();
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(markup)))}`;
    await img.decode();
    const canvas = document.querySelector('canvas');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) throw new Error('No canvas');
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return Array.from({ length: size * size }, (_, k) => data[k * 4 + 3] ?? 0);
  }, { markup: svg, size: RENDER_SIZE });
  return Uint8Array.from(bytes);
};

const outlines: Outline[] = [];
const rejected: Rejection[] = [];
for (const emoji of wanted) {
  const id = `object-${slug(emoji.name)}`;
  const name = labelFor(emoji.name);
  const pieces = silhouettePieces(await alphaOf(readFileSync(join(svgDir, emoji.file), 'utf8')), RENDER_SIZE);
  const rings = toRings(keepPieces(pieces));
  const problem = problemWith(rings);
  if (problem) rejected.push({ id, label: name, reason: problem });
  else outlines.push({ id, label: name, category: emoji.subgroup, rings });
}
await browser.close();

writeFileSync(outPath, JSON.stringify(outlines));
writeFileSync(reportPath, JSON.stringify(rejected, null, 1));
console.log(`${wanted.length} emoji of things: ${outlines.length} kept, ${rejected.length} rejected`);
