/**
 * Draws the subreddit banner as an SVG in the game's style.
 * Usage: node <bundled banner.mjs> <out.svg> <fraunces.woff2> [width] [height]
 * Reddit's desktop banner is 1920×384; the title stays in the middle so the
 * shorter crops Reddit uses on phones and small banner heights keep it intact.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SILHOUETTES } from '../../src/shared/silhouettes';

const [out = 'banner.svg', fontPath = '', w = '1920', h = '384'] = process.argv.slice(2);
const W = Number(w);
const H = Number(h);
const SAND = '#EFD9B4';
const PERI = '#B2C4FF';
const BLADE = '#FF5A44';
const font = readFileSync(fontPath).toString('base64');
const k = H / 384;
const cx = W / 2;
const cy = H / 2;

/** A silhouette's outline, scaled to `size`, tilted and centred at (x, y). */
const outline = (name: string, x: number, y: number, size: number, tilt: number): string => {
  const pts = SILHOUETTES.find((s) => s.name === name)?.pts ?? [];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const moved = pts.map((p) => {
    const px = ((p[0] - mx) / span) * size;
    const py = ((p[1] - my) / span) * size;
    return `${(x + px * c - py * s).toFixed(1)} ${(y + px * s + py * c).toFixed(1)}`;
  });
  return `M${moved.join('L')}Z`;
};

let count = 0;
/** A silhouette cut through its centre at `angle`, its halves parted by `gap`. */
const cutShape = (name: string, x: number, y: number, size: number, tilt: number, angle: number, gap: number): string => {
  const id = `cut${count++}`;
  const d = outline(name, x, y, size, tilt);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  const far = 2000;
  const side = (sign: number): string =>
    [
      [x - ux * far, y - uy * far],
      [x + ux * far, y + uy * far],
      [x + ux * far + nx * far * sign, y + uy * far + ny * far * sign],
      [x - ux * far + nx * far * sign, y - uy * far + ny * far * sign],
    ]
      .map((p) => p.join(','))
      .join(' ');
  return `
  <clipPath id="${id}a"><polygon points="${side(-1)}"/></clipPath>
  <clipPath id="${id}b"><polygon points="${side(1)}"/></clipPath>
  <g filter="url(#shadow)">
    <g clip-path="url(#${id}a)" transform="translate(${-nx * gap} ${-ny * gap})"><path d="${d}" fill="${SAND}"/><path d="${d}" fill="url(#sheen)"/></g>
    <g clip-path="url(#${id}b)" transform="translate(${nx * gap} ${ny * gap})"><path d="${d}" fill="${PERI}"/><path d="${d}" fill="url(#sheen)"/></g>
  </g>`;
};

// Decorations stay well away from the centre, so cropping never reaches the title.
const decorations = [
  cutShape('tree', cx - 880 * k, cy - 30 * k, 130 * k, 0.15, 0.2, 6 * k),
  cutShape('heart', cx - 680 * k, cy + 25 * k, 150 * k, -0.25, -0.5, 7 * k),
  cutShape('cloud', cx - 470 * k, cy - 70 * k, 120 * k, 0.1, 0.35, 6 * k),
  cutShape('fish', cx + 480 * k, cy + 65 * k, 140 * k, -0.15, -0.3, 6 * k),
  cutShape('crown', cx + 690 * k, cy - 60 * k, 130 * k, 0.2, 0.45, 6 * k),
  cutShape('mushroom', cx + 890 * k, cy + 55 * k, 110 * k, -0.2, -0.15, 5 * k),
].join('');

// The title is cut along a gentle diagonal, matching the in-game logo.
const lift = 7 * k;
const bladeHalf = 262 * k;
const slope = 38 / 760;
const grid = 32 * k;
const major = 160 * k;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <style>@font-face{font-family:F;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900;}</style>
  <radialGradient id="bg" cx="0.5" cy="0.5" r="0.7"><stop offset="0" stop-color="#1d6155"/><stop offset="0.7" stop-color="#124a40"/><stop offset="1" stop-color="#0b2e29"/></radialGradient>
  <radialGradient id="glowA" cx="0.25" cy="0.2" r="0.35"><stop offset="0" stop-color="#ffb84a" stop-opacity="0.22"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB" cx="0.78" cy="0.85" r="0.35"><stop offset="0" stop-color="#7d8cff" stop-opacity="0.28"/><stop offset="1" stop-color="#7d8cff" stop-opacity="0"/></radialGradient>
  <pattern id="grid" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse" x="${cx % grid}" y="${cy % grid}"><path d="M${grid} 0H0V${grid}" fill="none" stroke="#d6ffec" stroke-opacity="0.08" stroke-width="1"/></pattern>
  <pattern id="major" width="${major}" height="${major}" patternUnits="userSpaceOnUse" x="${cx % major}" y="${cy % major}"><path d="M${major} 0H0V${major}" fill="none" stroke="#d6ffec" stroke-opacity="0.12" stroke-width="1.5"/></pattern>
  <linearGradient id="sheen" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.08"/></linearGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="${4 * k}" dy="${7 * k}" stdDeviation="${5 * k}" flood-color="#021411" flood-opacity="0.5"/></filter>
  <filter id="glow" x="-5%" y="-300%" width="110%" height="700%"><feGaussianBlur stdDeviation="${5 * k}"/></filter>
  <clipPath id="titleTop"><polygon points="0,0 ${W},0 ${W},${cy - W * slope / 2 + lift} 0,${cy + W * slope / 2 + lift}"/></clipPath>
  <clipPath id="titleBottom"><polygon points="0,${cy + W * slope / 2 + lift} ${W},${cy - W * slope / 2 + lift} ${W},${H} 0,${H}"/></clipPath>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#glowA)"/>
<rect width="${W}" height="${H}" fill="url(#glowB)"/>
<rect width="${W}" height="${H}" fill="url(#grid)"/>
<rect width="${W}" height="${H}" fill="url(#major)"/>
${decorations}
<!-- The title is already cut: its halves sit apart, with a thin glint of the blade in the gap at either end. -->
<g font-family="F" font-weight="800" font-size="${150 * k}" text-anchor="middle" letter-spacing="${-5 * k}" filter="url(#shadow)" style="font-variation-settings:'SOFT' 100,'WONK' 1">
  <text x="${cx}" y="${cy + 46 * k}" fill="${SAND}" clip-path="url(#titleTop)" transform="translate(${-3 * k} ${-9 * k})">Halve It</text>
  <text x="${cx}" y="${cy + 46 * k}" fill="${PERI}" clip-path="url(#titleBottom)" transform="translate(${3 * k} ${9 * k})">Halve It</text>
</g>
<g stroke-linecap="round">
  <line x1="${cx - bladeHalf - 130 * k}" y1="${cy + lift + (bladeHalf + 130 * k) * slope}" x2="${cx - bladeHalf - 6 * k}" y2="${cy + lift + (bladeHalf + 6 * k) * slope}" stroke="${BLADE}" stroke-width="${7 * k}" filter="url(#glow)" opacity="0.9"/>
  <line x1="${cx - bladeHalf - 130 * k}" y1="${cy + lift + (bladeHalf + 130 * k) * slope}" x2="${cx - bladeHalf - 6 * k}" y2="${cy + lift + (bladeHalf + 6 * k) * slope}" stroke="#FFE8E2" stroke-width="${3 * k}"/>
  <line x1="${cx + bladeHalf + 6 * k}" y1="${cy + lift - (bladeHalf + 6 * k) * slope}" x2="${cx + bladeHalf + 130 * k}" y2="${cy + lift - (bladeHalf + 130 * k) * slope}" stroke="${BLADE}" stroke-width="${7 * k}" filter="url(#glow)" opacity="0.9"/>
  <line x1="${cx + bladeHalf + 6 * k}" y1="${cy + lift - (bladeHalf + 6 * k) * slope}" x2="${cx + bladeHalf + 130 * k}" y2="${cy + lift - (bladeHalf + 130 * k) * slope}" stroke="#FFE8E2" stroke-width="${3 * k}"/>
</g>
<text x="${cx}" y="${cy + 112 * k}" text-anchor="middle" font-family="F" font-weight="700" font-size="${30 * k}" fill="#fff" style="font-variation-settings:'SOFT' 100">Five shapes a day. One straight cut each.</text>
</svg>`;

writeFileSync(out, svg);
