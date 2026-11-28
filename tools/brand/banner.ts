/**
 * Draws the subreddit banner as an SVG in the game's "Neon workshop" look.
 * Usage: node <bundled banner.mjs> <out.svg> <outfit.woff2> [width] [height]
 * Reddit's desktop banner is 1920×384; the title stays in the middle so the
 * shorter crops Reddit uses on phones and small banner heights keep it intact.
 */
import { writeFileSync } from 'node:fs';
import { backdrop, blade, cutOutline, cutTitle, neonDefs, outfitFace } from './neon';

const [out = 'banner.svg', outfitPath = '', w = '1920', h = '384'] = process.argv.slice(2);
const W = Number(w);
const H = Number(h);
const k = H / 384;
const cx = W / 2;
const cy = H / 2;

// Outlines from the daily pool, cut and parted. They stay well away from the
// centre, so cropping never reaches the title.
const decorations = [
  cutOutline('object-red-apple', cx - 860 * k, cy - 40 * k, 130 * k, 0.12, 0.3, 6 * k),
  cutOutline('country-united-states-of-america', cx - 650 * k, cy + 45 * k, 190 * k, -0.08, -0.25, 7 * k),
  cutOutline('object-guitar', cx - 455 * k, cy - 65 * k, 135 * k, 0.5, -0.45, 6 * k),
  cutOutline('object-whale', cx + 470 * k, cy + 70 * k, 150 * k, -0.1, 0.3, 6 * k),
  cutOutline('country-australia', cx + 680 * k, cy - 50 * k, 165 * k, 0.1, -0.35, 7 * k),
  cutOutline('object-rocket', cx + 875 * k, cy + 55 * k, 125 * k, 0.25, 0.4, 6 * k),
].join('');

// The title is cut along the logo's gentle diagonal, the blade glinting out of the gap at both ends.
const titleSize = 150 * k;
const baseline = cy + 40 * k;
const middle = baseline - titleSize * 0.36;
const slope = Math.tan(-0.065);
const titleHalf = titleSize * 1.7;
const inner = titleHalf + 25 * k;
const outer = titleHalf + 150 * k;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>${outfitFace(outfitPath)}${neonDefs(k)}</defs>
${backdrop(W, H, 48 * k)}
${decorations}
${blade(cx - outer, middle - outer * slope, cx - inner, middle - inner * slope, 4 * k)}
${blade(cx + inner, middle + inner * slope, cx + outer, middle + outer * slope, 4 * k)}
${cutTitle(cx, baseline, titleSize, 8 * k)}
<text x="${cx}" y="${cy + 112 * k}" text-anchor="middle" font-family="O" font-weight="700" font-size="${32 * k}" fill="#fff">Five shapes a day. One straight cut each.</text>
</svg>`;

writeFileSync(out, svg);
