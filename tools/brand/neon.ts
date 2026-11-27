/**
 * The "Neon workshop" look for brand art, shared by the icon, banner and
 * catalog tile: the game's indigo-violet background and glows, the sand and
 * periwinkle paper halves, the red blade and the Outfit display font.
 */
import { readFileSync } from 'node:fs';
import { type Ring, halvingCut } from '../../src/shared/geometry';
import outlines from '../../src/shared/outlines.json';

export const SAND = '#EFD9B4';
export const PERI = '#B2C4FF';
export const BLADE = '#FF5A44';

/** Outfit, embedded so the SVG renders the same anywhere. */
export const outfitFace = (woff2Path: string): string =>
  `<style>@font-face{font-family:O;src:url(data:font/woff2;base64,${readFileSync(woff2Path).toString('base64')}) format('woff2');font-weight:100 900;}</style>`;

/**
 * Gradients and filters every piece uses. `k` scales blurs and shadows.
 * The glows match the game's background (src/client/index.css).
 */
export const neonDefs = (k: number): string => `
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2884"/><stop offset="0.55" stop-color="#1a1c5c"/><stop offset="1" stop-color="#14154a"/></linearGradient>
  <radialGradient id="glowTop" cx="0.5" cy="0" r="0.7"><stop offset="0" stop-color="#4a3bb5" stop-opacity="0.9"/><stop offset="1" stop-color="#4a3bb5" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowA" cx="0.18" cy="0.25" r="0.42"><stop offset="0" stop-color="#ff3cdc" stop-opacity="0.55"/><stop offset="1" stop-color="#ff3cdc" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowB" cx="0.8" cy="0.75" r="0.45"><stop offset="0" stop-color="#7850ff" stop-opacity="0.65"/><stop offset="1" stop-color="#7850ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowC" cx="0.82" cy="0.18" r="0.36"><stop offset="0" stop-color="#1ebeff" stop-opacity="0.5"/><stop offset="1" stop-color="#1ebeff" stop-opacity="0"/></radialGradient>
  <radialGradient id="glowD" cx="0.2" cy="0.9" r="0.3"><stop offset="0" stop-color="#ff785a" stop-opacity="0.35"/><stop offset="1" stop-color="#ff785a" stop-opacity="0"/></radialGradient>
  <linearGradient id="sheen" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.38"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.08"/></linearGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="${3 * k}" dy="${6 * k}" stdDeviation="${5 * k}" flood-color="#04061e" flood-opacity="0.55"/></filter>
  <filter id="bladeGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${4 * k}"/></filter>`;

/** The background: indigo base, glows, and a faint cutting-mat grid of `cell` units. */
export const backdrop = (w: number, h: number, cell: number): string => {
  const lines: string[] = [];
  for (let x = cell; x < w; x += cell) lines.push(`M${x} 0V${h}`);
  for (let y = cell; y < h; y += cell) lines.push(`M0 ${y}H${w}`);
  return `
<rect width="${w}" height="${h}" fill="url(#bg)"/>
${['glowTop', 'glowA', 'glowB', 'glowC', 'glowD'].map((id) => `<rect width="${w}" height="${h}" fill="url(#${id})"/>`).join('')}
<path d="${lines.join('')}" stroke="rgb(130 200 255)" stroke-opacity="0.07" stroke-width="${Math.max(1, cell / 40)}"/>`;
};

/** The blade: a red glow with a pale core, from (x1, y1) to (x2, y2). */
export const blade = (x1: number, y1: number, x2: number, y2: number, width: number): string => `
<g stroke-linecap="round">
  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BLADE}" stroke-width="${width * 2.4}" filter="url(#bladeGlow)" opacity="0.9"/>
  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BLADE}" stroke-width="${width}"/>
  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#FFE8E2" stroke-width="${width * 0.4}"/>
</g>`;

let clipCount = 0;

/**
 * Any SVG content cut along the line through (x, y) at `angle`, the top half
 * sand-side and the bottom half moved apart by `gap` along the cut's normal.
 * `paint(fill)` draws the content in a fill colour.
 */
export const cutApart = (paint: (fill: string) => string, x: number, y: number, angle: number, gap: number): string => {
  const id = `cut${clipCount++}`;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const nx = -uy;
  const ny = ux;
  const far = 5000;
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
  <g transform="translate(${-nx * gap} ${-ny * gap})"><g clip-path="url(#${id}a)">${paint(SAND)}${paint('url(#sheen)')}</g></g>
  <g transform="translate(${nx * gap} ${ny * gap})"><g clip-path="url(#${id}b)">${paint(PERI)}${paint('url(#sheen)')}</g></g>
</g>`;
};

/** A pool outline's rings, `size` across, tilted and centred at (x, y). */
const placeOutline = (id: string, x: number, y: number, size: number, tilt: number): Ring[] => {
  const found = outlines.find((o) => o.id === id);
  if (!found) throw new Error(`No outline "${id}" in outlines.json`);
  const pts = found.rings.flatMap((r) => r.pts);
  const xs = pts.map((p) => p[0] ?? 0);
  const ys = pts.map((p) => p[1] ?? 0);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  return found.rings.map((ring) => ({
    hole: ring.hole,
    pts: ring.pts.map((p) => {
      const px = (((p[0] ?? 0) - mx) / span) * size;
      const py = (((p[1] ?? 0) - my) / span) * size;
      return [x + px * c - py * s, y + px * s + py * c];
    }),
  }));
};

const ringsPath = (rings: Ring[]): string =>
  rings.map((r) => `M${r.pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`).join('');

/**
 * A pool outline cut exactly in half at `angle`, with the game's own geometry,
 * and its halves parted.
 */
export const cutOutline = (id: string, x: number, y: number, size: number, tilt: number, angle: number, gap: number): string => {
  // halvingCut works on the game's 100-unit board, where shapes span 68.
  const board = { kind: 'outline', rings: placeOutline(id, 50, 50, 68, tilt) };
  const [x1, y1, x2, y2] = halvingCut(board, angle);
  const scale = size / 68;
  const at = (bx: number, by: number): [number, number] => [x + (bx - 50) * scale, y + (by - 50) * scale];
  const [px, py] = at((x1 + x2) / 2, (y1 + y2) / 2);
  const d = ringsPath(placeOutline(id, x, y, size, tilt));
  return cutApart((fill) => `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`, px, py, angle, gap);
};

/** "Halve It" in Outfit, cut along a gentle diagonal through its middle, like the in-game logo. */
export const cutTitle = (x: number, baseline: number, size: number, gap: number): string => {
  const middle = baseline - size * 0.36;
  const text = (fill: string) =>
    `<text x="${x}" y="${baseline}" font-family="O" font-weight="800" font-size="${size}" letter-spacing="${-size * 0.03}" text-anchor="middle" fill="${fill}">Halve It</text>`;
  return cutApart(text, x, middle, -0.065, gap);
};
