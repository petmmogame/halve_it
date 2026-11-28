/**
 * Draws the app icon as an SVG: an Outfit "H" cut along a diagonal, its sand
 * and periwinkle halves parted around the blade, on the neon background.
 * Usage: node <bundled icon.mjs> <out.svg> <outfit.woff2>
 * Reddit shows the icon in a circle, so the mark stays well inside one.
 */
import { writeFileSync } from 'node:fs';
import { backdrop, blade, cutApart, neonDefs, outfitFace } from './neon';

const [out = 'icon.svg', outfitPath = ''] = process.argv.slice(2);
const S = 1024;
const k = S / 256;
const centre = S / 2;
const size = 760;
// Outfit's capitals are about 0.7em tall, so this baseline centres the H.
const baseline = centre + size * 0.35;
const angle = -0.36;
const gap = 26;

const letter = (fill: string) =>
  `<text x="${centre}" y="${baseline}" font-family="O" font-weight="800" font-size="${size}" text-anchor="middle" fill="${fill}">H</text>`;

const reach = 400;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
<defs>${outfitFace(outfitPath)}${neonDefs(k)}</defs>
${backdrop(S, S, 64)}
${cutApart(letter, centre, centre, angle, gap)}
${blade(centre - Math.cos(angle) * reach, centre - Math.sin(angle) * reach, centre + Math.cos(angle) * reach, centre + Math.sin(angle) * reach, 10)}
</svg>`;

writeFileSync(out, svg);
