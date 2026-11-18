/**
 * Draws the in-app catalog artwork as SVG:
 *  - promo.svg: 1500×1000 animated scene for the featuring video (and its still fallback)
 *  - tile.svg: 560×256 catalog tile
 * Usage: node <bundled promo.mjs> <outDir> <fraunces.woff2> <manrope.woff2>
 * The scores shown are the real splits of the cuts drawn, worked out with the
 * game's own geometry.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { type Cut, type Pt, type Shape, halvingCut, leftShare, shapePath } from '../../src/shared/geometry';
import { SILHOUETTES } from '../../src/shared/silhouettes';

const [outDir = '.', frauncesPath = '', manropePath = ''] = process.argv.slice(2);
const SAND = '#EFD9B4';
const PERI = '#B2C4FF';
const BLADE = '#FF5A44';
const GRADE = { great: '#86DD97', good: '#F2D75C', okay: '#F5A04E', rough: '#F0625F' };
const fraunces = readFileSync(frauncesPath).toString('base64');
const manrope = readFileSync(manropePath).toString('base64');

const fonts = `<style>
@font-face{font-family:F;src:url(data:font/woff2;base64,${fraunces}) format('woff2');font-weight:100 900;}
@font-face{font-family:M;src:url(data:font/woff2;base64,${manrope}) format('woff2');font-weight:200 800;}
.display{font-family:F;font-variation-settings:'SOFT' 100,'WONK' 1}
.sans{font-family:M}
</style>`;

/** A silhouette fitted into a box of `size` centred at (cx, cy), in a 100-unit board for the geometry. */
const silhouette = (name: string, tilt: number): Shape => {
  const pts = SILHOUETTES.find((s) => s.name === name)?.pts ?? [];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  return {
    kind: 'silhouette',
    name,
    rings: [
      {
        hole: false,
        pts: pts.map((p): Pt => {
          const x = ((p[0] - mx) / span) * 68;
          const y = ((p[1] - my) / span) * 68;
          return [50 + x * c - y * s, 50 + x * s + y * c];
        }),
      },
    ],
  };
};

const gradeOf = (off: number): keyof typeof GRADE =>
  off < 1 ? 'great' : off < 3 ? 'good' : off < 6 ? 'okay' : 'rough';

const sideOf = (cut: Cut, sign: 1 | -1): string => {
  const len = Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) || 1;
  const ux = (cut[2] - cut[0]) / len;
  const uy = (cut[3] - cut[1]) / len;
  const nx = -uy * 400 * sign;
  const ny = ux * 400 * sign;
  const a: Pt = [cut[0] - ux * 300, cut[1] - uy * 300];
  const b: Pt = [cut[2] + ux * 300, cut[3] + uy * 300];
  return `${a[0]},${a[1]} ${b[0]},${b[1]} ${b[0] + nx},${b[1] + ny} ${a[0] + nx},${a[1] + ny}`;
};

/* ------------------------------------------------------------------ */
/* Featuring scene: three shapes are cut in turn on the mat.          */
/* ------------------------------------------------------------------ */

const LOOP = 9; // seconds; three scenes of three seconds each
const scenes = [
  { name: 'heart', tilt: -0.12, angle: -0.35, target: 54, note: 'Close!' },
  { name: 'australia', tilt: 0.04, angle: 0.25, target: 61, note: 'Ouch.' },
  { name: 'crown', tilt: 0.08, angle: -0.18, target: 50, note: 'Perfect!' },
];

// The board: 100 game units drawn at this scale inside the mat panel.
const BOARD = { x: 200, y: 330, w: 1100, h: 590 };
const UNIT = 5.6;
const boardX = BOARD.x + BOARD.w / 2 - 50 * UNIT;
const boardY = BOARD.y + BOARD.h / 2 - 50 * UNIT;

const sceneSvg = (index: number): string => {
  const scene = scenes[index];
  if (!scene) return '';
  const shape = silhouette(scene.name, scene.tilt);
  const cut = halvingCut(shape, scene.angle, scene.target);
  const left = leftShare(shape, cut);
  const big = Math.round(Math.max(left, 100 - left));
  const off = Math.abs(50 - left);
  const path = shapePath(shape);
  const len = Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) || 1;
  const nx = -(cut[3] - cut[1]) / len;
  const ny = (cut[2] - cut[0]) / len;
  const gap = 2.4;
  const id = `s${index}`;

  // Timing inside this scene's third of the loop.
  const start = index / scenes.length;
  const span = 1 / scenes.length;
  const at = (f: number) => (start + f * span).toFixed(4);
  const times = (fs: number[]) => ['0', ...fs.map(at), '1'].join(';');
  const visible = `<animate attributeName="opacity" dur="${LOOP}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${['0', at(0), at(1)].join(';')}" values="0;1;0"/>`;
  const part = (sign: 1 | -1) =>
    `<animateTransform attributeName="transform" type="translate" dur="${LOOP}s" repeatCount="indefinite" keyTimes="${times([0, 0.3, 0.42, 0.95])}" values="0 0;0 0;0 0;${nx * gap * sign} ${ny * gap * sign};${nx * gap * sign} ${ny * gap * sign};0 0"/>`;
  const blade: Cut = [cut[0], cut[1], cut[2], cut[3]];
  const readout = `
    <g opacity="0" transform="translate(${BOARD.x + BOARD.w - 40} ${BOARD.y + 40})">
      <animate attributeName="opacity" dur="${LOOP}s" repeatCount="indefinite" keyTimes="${times([0, 0.44, 0.5, 0.9, 0.96])}" values="0;0;0;1;1;0;0"/>
      <rect x="-300" y="0" width="300" height="140" rx="26" fill="#061c18" fill-opacity="0.85" stroke="#d6ffec" stroke-opacity="0.12"/>
      <text x="-150" y="72" text-anchor="middle" class="display" font-weight="800" font-size="64"><tspan fill="${SAND}">${big}</tspan><tspan fill="#ffffff" fill-opacity="0.6" font-weight="500"> / </tspan><tspan fill="${PERI}">${100 - big}</tspan></text>
      <text x="-150" y="114" text-anchor="middle" class="sans" font-weight="800" font-size="28" fill="${GRADE[gradeOf(off)]}">${scene.note}</text>
    </g>`;

  return `
  <g opacity="0">${visible}
    <defs>
      <clipPath id="${id}a"><polygon points="${sideOf(cut, 1)}"/></clipPath>
      <clipPath id="${id}b"><polygon points="${sideOf(cut, -1)}"/></clipPath>
    </defs>
    <g transform="translate(${boardX} ${boardY}) scale(${UNIT})">
      <g>${part(1)}<path d="${path}" clip-path="url(#${id}a)" fill="#021411" fill-opacity="0.45" transform="translate(0.8 1.3)"/></g>
      <g>${part(-1)}<path d="${path}" clip-path="url(#${id}b)" fill="#021411" fill-opacity="0.45" transform="translate(0.8 1.3)"/></g>
      <path d="${path}" fill="${SAND}"><animate attributeName="opacity" dur="${LOOP}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${times([0.4, 0.97])}" values="1;0;1;1"/></path>
      <g>${part(1)}<g clip-path="url(#${id}a)"><path d="${path}" fill="${SAND}"/><path d="${path}" fill="url(#sheen)"/></g></g>
      <g>${part(-1)}<g clip-path="url(#${id}b)"><path d="${path}" fill="${SAND}"/><path d="${path}" fill="${PERI}"><animate attributeName="opacity" dur="${LOOP}s" repeatCount="indefinite" keyTimes="${times([0.3, 0.42, 0.9, 0.97])}" values="0;0;0;1;1;0;0"/></path><path d="${path}" fill="url(#sheen)"/></g></g>
      <line x1="${blade[0]}" y1="${blade[1]}" x2="${blade[2]}" y2="${blade[3]}" stroke="#fff6e8" stroke-width="0.9" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" filter="url(#bladeGlow)">
        <animate attributeName="stroke-dashoffset" dur="${LOOP}s" repeatCount="indefinite" keyTimes="${times([0.18, 0.32])}" values="1;1;0;0"/>
        <animate attributeName="opacity" dur="${LOOP}s" repeatCount="indefinite" keyTimes="${times([0.16, 0.18, 0.36, 0.46])}" values="0;0;1;1;0;0"/>
      </line>
    </g>
    ${readout}
  </g>`;
};

const gridPattern = (id: string, size: number, opacity: number, width: number) =>
  `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><path d="M${size} 0H0V${size}" fill="none" stroke="#d6ffec" stroke-opacity="${opacity}" stroke-width="${width}"/></pattern>`;

const sharedDefs = `
  <radialGradient id="bg" cx="0.5" cy="0.25" r="0.9"><stop offset="0" stop-color="#1b5a4f"/><stop offset="0.6" stop-color="#0f3d35"/><stop offset="1" stop-color="#0a2a25"/></radialGradient>
  <radialGradient id="glowA" cx="0.15" cy="0.15" r="0.45"><stop offset="0" stop-color="#ffb84a" stop-opacity="0.3"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB" cx="0.9" cy="0.9" r="0.45"><stop offset="0" stop-color="#7d8cff" stop-opacity="0.35"/><stop offset="1" stop-color="#7d8cff" stop-opacity="0"/></radialGradient>
  <radialGradient id="mat" cx="0.5" cy="0.4" r="0.8"><stop offset="0" stop-color="#16564b"/><stop offset="1" stop-color="#124a40"/></radialGradient>
  ${gridPattern('minor', 22.4, 0.08, 1)}
  ${gridPattern('major', 112, 0.14, 1.5)}
  <linearGradient id="sheen" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.08"/></linearGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="4" dy="8" stdDeviation="7" flood-color="#021411" flood-opacity="0.55"/></filter>
  <filter id="bladeGlow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="0" stdDeviation="0.6" flood-color="${BLADE}" flood-opacity="1"/></filter>`;

/** "Halve It" cut in two along a gentle diagonal, centred on (x, baseline). */
const title = (x: number, baseline: number, size: number, id: string): string => {
  const mid = baseline - size * 0.24;
  const slope = 0.05;
  const span = size * 3;
  return `
  <clipPath id="${id}t"><polygon points="${x - span},${mid - span} ${x + span},${mid - span} ${x + span},${mid - slope * span} ${x - span},${mid + slope * span}"/></clipPath>
  <clipPath id="${id}b"><polygon points="${x - span},${mid + slope * span} ${x + span},${mid - slope * span} ${x + span},${mid + span} ${x - span},${mid + span}"/></clipPath>
  <g class="display" font-weight="800" font-size="${size}" text-anchor="middle" letter-spacing="${-size * 0.03}" filter="url(#shadow)">
    <text x="${x}" y="${baseline}" fill="${SAND}" clip-path="url(#${id}t)" transform="translate(${-size * 0.02} ${-size * 0.05})">Halve It</text>
    <text x="${x}" y="${baseline}" fill="${PERI}" clip-path="url(#${id}b)" transform="translate(${size * 0.02} ${size * 0.05})">Halve It</text>
  </g>`;
};

const promo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 1000" width="1500" height="1000">
<defs>${fonts}${sharedDefs}</defs>
<rect width="1500" height="1000" fill="url(#bg)"/>
<rect x="-200" y="-200" width="1900" height="1400" fill="url(#glowA)"><animateTransform attributeName="transform" type="translate" dur="${LOOP}s" repeatCount="indefinite" values="0 0;60 30;0 0"/></rect>
<rect x="-200" y="-200" width="1900" height="1400" fill="url(#glowB)"><animateTransform attributeName="transform" type="translate" dur="${LOOP}s" repeatCount="indefinite" values="0 0;-60 -30;0 0"/></rect>
${title(750, 205, 170, 'promo')}
<text x="750" y="282" text-anchor="middle" class="display" font-weight="700" font-size="46" fill="#ffffff">Can you cut this <tspan fill="${SAND}">perfectly in half?</tspan></text>
<g filter="url(#shadow)">
  <rect x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.w}" height="${BOARD.h}" rx="34" fill="url(#mat)"/>
</g>
<rect x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.w}" height="${BOARD.h}" rx="34" fill="url(#minor)"/>
<rect x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.w}" height="${BOARD.h}" rx="34" fill="url(#major)"/>
<rect x="${BOARD.x}" y="${BOARD.y}" width="${BOARD.w}" height="${BOARD.h}" rx="34" fill="none" stroke="#d6ffec" stroke-opacity="0.14" stroke-width="2"/>
${scenes.map((_, i) => sceneSvg(i)).join('')}
<text x="750" y="970" text-anchor="middle" class="sans" font-weight="700" font-size="28" fill="#ffffff" fill-opacity="0.8">Five new shapes every day · One straight cut each</text>
</svg>`;
writeFileSync(`${outDir}/promo.svg`, promo);

/* ------------------------------------------------------------------ */
/* Catalog tile: 560×256                                              */
/* ------------------------------------------------------------------ */

const heart = silhouette('heart', -0.15);
const heartCut = halvingCut(heart, -0.4, 50);
const hp = shapePath(heart);
const hlen = Math.hypot(heartCut[2] - heartCut[0], heartCut[3] - heartCut[1]) || 1;
const hnx = (-(heartCut[3] - heartCut[1]) / hlen) * 2.6;
const hny = ((heartCut[2] - heartCut[0]) / hlen) * 2.6;

const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 256" width="560" height="256">
<defs>${fonts}${sharedDefs}
  <clipPath id="ha"><polygon points="${sideOf(heartCut, 1)}"/></clipPath>
  <clipPath id="hb"><polygon points="${sideOf(heartCut, -1)}"/></clipPath>
</defs>
<rect width="560" height="256" fill="url(#bg)"/>
<rect width="560" height="256" fill="url(#glowA)"/>
<rect width="560" height="256" fill="url(#glowB)"/>
<rect width="560" height="256" fill="url(#minor)"/>
<rect width="560" height="256" fill="url(#major)"/>
${title(205, 140, 84, 'tile')}
<text x="205" y="190" text-anchor="middle" class="display" font-weight="700" font-size="25" fill="#ffffff">Cut it <tspan fill="${SAND}">perfectly in half</tspan></text>
<g transform="translate(372 30) scale(1.95)" filter="url(#shadow)">
  <g transform="translate(${hnx} ${hny})" clip-path="url(#ha)"><path d="${hp}" fill="${SAND}"/><path d="${hp}" fill="url(#sheen)"/></g>
  <g transform="translate(${-hnx} ${-hny})" clip-path="url(#hb)"><path d="${hp}" fill="${PERI}"/><path d="${hp}" fill="url(#sheen)"/></g>
</g>
</svg>`;
writeFileSync(`${outDir}/tile.svg`, tile);
