/**
 * Draws the subreddit's custom emoji for badge flair, as 128×128 SVGs on a
 * small neon plate so they read on both light and dark Reddit themes:
 * the split "H", a streak flame cut in half, a perfect cut, gold, silver and
 * bronze trophies, the developer's "</>", a challenger's "VS" and a creator's
 * pencil.
 * Usage: node <bundled emoji.mjs> <out dir> <outfit.woff2>
 */
import { writeFileSync } from 'node:fs';
import { blade, cutApart, cutOutline, neonDefs, outfitFace, ringsPath } from './neon';
import { placeOutline } from './place';

const [outDir = '.', outfitPath = ''] = process.argv.slice(2);
const S = 128;
const C = S / 2;

const plate = `
<rect x="3" y="3" width="122" height="122" rx="30" fill="url(#bg)"/>
<rect x="3" y="3" width="122" height="122" rx="30" fill="url(#glowA)"/>
<rect x="3" y="3" width="122" height="122" rx="30" fill="url(#glowC)"/>
<rect x="4" y="4" width="120" height="120" rx="29" fill="none" stroke="rgb(150 220 255 / 0.45)" stroke-width="2"/>`;

const emoji = (body: string, defs = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
<defs>${outfitFace(outfitPath)}${neonDefs(0.5)}${defs}</defs>
${plate}
${body}
</svg>`;

const splitH = (): string => {
  const size = 104;
  const angle = -0.36;
  const letter = (fill: string) =>
    `<text x="${C}" y="${C + size * 0.35}" font-family="O" font-weight="800" font-size="${size}" text-anchor="middle" fill="${fill}">H</text>`;
  const reach = 56;
  return emoji(
    cutApart(letter, C, C, angle, 4) +
      blade(C - Math.cos(angle) * reach, C - Math.sin(angle) * reach, C + Math.cos(angle) * reach, C + Math.sin(angle) * reach, 3.5)
  );
};

type Metal = { light: string; mid: string; dark: string; edge: string };

const METALS: Record<'gold' | 'silver' | 'bronze', Metal> = {
  gold: { light: '#fff3b0', mid: '#f5b91f', dark: '#a86a00', edge: '#ffe17a' },
  silver: { light: '#ffffff', mid: '#c3cde2', dark: '#6f7c9c', edge: '#e6eeff' },
  bronze: { light: '#ffd6b0', mid: '#d98446', dark: '#7f3f16', edge: '#ffb27a' },
};

/** A trophy in polished metal with a glowing edge in the metal's own light colour. */
const trophy = (metal: Metal): string => {
  const d = ringsPath(placeOutline('object-trophy', C, C + 1, 98, 0));
  const defs = `
<linearGradient id="metal" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${metal.light}"/><stop offset="0.5" stop-color="${metal.mid}"/><stop offset="1" stop-color="${metal.dark}"/></linearGradient>
<filter id="edgeGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>`;
  return emoji(
    `<path d="${d}" fill="none" stroke="${metal.edge}" stroke-width="5" filter="url(#edgeGlow)" opacity="0.9" fill-rule="evenodd"/>
<g filter="url(#shadow)"><path d="${d}" fill="url(#metal)" fill-rule="evenodd"/><path d="${d}" fill="url(#sheen)" fill-rule="evenodd"/></g>
<path d="${d}" fill="none" stroke="${metal.edge}" stroke-width="2" stroke-linejoin="round" fill-rule="evenodd"/>`,
    defs
  );
};

/** A shiny green apple cut exactly in half, the blade in the cut. */
const perfectApple = (): string => {
  const angle = -0.6;
  const gap = 4;
  const defs = `
<linearGradient id="appleTop" x1="0.2" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#d8ff8a"/><stop offset="0.45" stop-color="#7ddc3a"/><stop offset="1" stop-color="#2f9a2a"/></linearGradient>
<linearGradient id="appleBottom" x1="0.2" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#b8f060"/><stop offset="0.5" stop-color="#5cc232"/><stop offset="1" stop-color="#1d7424"/></linearGradient>
<filter id="gloss" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>`;
  // The highlight sits on the top half, so it moves with it as the halves part.
  const lift = `translate(${Math.sin(angle) * gap} ${-Math.cos(angle) * gap})`;
  const highlight = `<g transform="${lift}"><ellipse cx="44" cy="52" rx="9" ry="15" transform="rotate(30 44 52)" fill="#fff" opacity="0.7" filter="url(#gloss)"/><ellipse cx="41" cy="47" rx="3" ry="5" transform="rotate(30 41 47)" fill="#fff" opacity="0.9"/></g>`;
  return emoji(cutOutline('object-red-apple', C, C + 2, 96, 0.1, angle, gap, 3, ['url(#appleTop)', 'url(#appleBottom)']) + highlight, defs);
};

/** Two-stop gradients for a cut emoji's top and bottom halves, the top a little lighter. */
const halfGradients = (top: [string, string], bottom: [string, string]): string => {
  const halves: [string, [string, string]][] = [
    ['top', top],
    ['bottom', bottom],
  ];
  return halves
    .map(
      ([id, [from, to]]) =>
        `<linearGradient id="${id}" x1="0.2" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`
    )
    .join('');
};

const HALVES: [string, string] = ['url(#top)', 'url(#bottom)'];

/** Short text cut in half along the logo's diagonal, with the blade, in a pair of gradients. */
const cutWord = (word: string, size: number, top: [string, string], bottom: [string, string]): string => {
  const angle = -0.36;
  const text = (fill: string) =>
    `<text x="${C}" y="${C + size * 0.35}" font-family="O" font-weight="800" font-size="${size}" letter-spacing="${-size * 0.04}" text-anchor="middle" fill="${fill}">${word}</text>`;
  const reach = 56;
  return emoji(
    cutApart(text, C, C, angle, 4, HALVES) +
      blade(C - Math.cos(angle) * reach, C - Math.sin(angle) * reach, C + Math.cos(angle) * reach, C + Math.sin(angle) * reach, 3.5),
    halfGradients(top, bottom)
  );
};

const files: Record<string, string> = {
  'halve-it': splitH(),
  'halve-streak': emoji(cutOutline('object-fire', C, C + 2, 100, 0, -0.55, 4)),
  'halve-perfect': perfectApple(),
  'halve-gold': trophy(METALS.gold),
  'halve-silver': trophy(METALS.silver),
  'halve-bronze': trophy(METALS.bronze),
  'halve-developer': cutWord('&lt;/&gt;', 84, ['#b8f3ff', '#3fc8ff'], ['#5fd0ff', '#2f6bff']),
  'halve-challenge': cutWord('VS', 92, ['#ff9cf0', '#ff3cdc'], ['#c77dff', '#7850ff']),
  'halve-create': emoji(
    cutOutline('object-pencil', C, C, 86, 0, -0.78, 4, 0, HALVES),
    halfGradients(['#fff0a8', '#ffd04a'], ['#ffd25a', '#e09a10'])
  ),
};

for (const [name, svg] of Object.entries(files)) writeFileSync(`${outDir}/${name}.svg`, svg);
