/**
 * Draws the 560×256 catalog tile as an SVG in the game's "Neon workshop" look.
 * Usage: node <bundled tile.mjs> <out.svg> <outfit.woff2>
 */
import { writeFileSync } from 'node:fs';
import { backdrop, cutOutline, cutTitle, neonDefs, outfitFace, SAND } from './neon';

const [out = 'tile.svg', outfitPath = ''] = process.argv.slice(2);
const W = 560;
const H = 256;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>${outfitFace(outfitPath)}${neonDefs(0.7)}</defs>
${backdrop(W, H, 32)}
${cutTitle(200, 138, 84, 5)}
<text x="200" y="188" text-anchor="middle" font-family="O" font-weight="700" font-size="24" fill="#fff">Cut it <tspan fill="${SAND}">perfectly in half</tspan></text>
${cutOutline('object-red-apple', 450, 128, 150, 0.1, -0.35, 6)}
</svg>`;

writeFileSync(out, svg);
