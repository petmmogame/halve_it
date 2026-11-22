/**
 * Meme-style silhouettes for the last shape of the day: generic shapes that
 * nod to internet culture (a cat loaf, a dancing banana, a stonks arrow),
 * drawn here from simple parts. None copies a specific character or image.
 *
 * Usage: node <bundled memes.mjs> <out.json> <report.json>
 * Needs Chrome and playwright-core (see render.ts).
 */
import { writeFileSync } from 'node:fs';
import { type Outline, type Rejection, problemWith } from './outline';
import { openTracer } from './render';

type Meme = { id: string; label: string; art: string };

/** Wraps drawing parts in a 200×200 SVG; strokes draw thick limbs and tails. */
const svg = (parts: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="#000" stroke="#000" stroke-linecap="round" stroke-linejoin="round">${parts}</svg>`;

/** A thick stroked line or curve. */
const limb = (d: string, width: number): string => `<path d="${d}" fill="none" stroke-width="${width}"/>`;

/** Pixel art from rows of text: '#' is a filled cell. */
const pixels = (rows: string[], cell: number, x0: number, y0: number): string =>
  rows
    .flatMap((row, y) =>
      [...row].map((c, x) =>
        c === '#' ? `<rect x="${x0 + x * cell}" y="${y0 + y * cell}" width="${cell + 0.5}" height="${cell + 0.5}"/>` : ''
      )
    )
    .join('');

const MEMES: Meme[] = [
  {
    id: 'cat-loaf',
    label: 'a cat loaf',
    art: svg(`<rect x="30" y="95" width="145" height="70" rx="34"/><circle cx="62" cy="88" r="30"/>
      <path d="M38 76 L36 40 L60 62 Z"/><path d="M66 59 L88 40 L90 75 Z"/>`),
  },
  {
    id: 'cat-in-a-box',
    label: 'a cat in a box',
    art: svg(`<rect x="40" y="110" width="120" height="75"/><path d="M40 110 L10 92 L14 108 L40 128 Z"/>
      <path d="M160 110 L190 92 L186 108 L160 128 Z"/><circle cx="100" cy="92" r="32"/>
      <path d="M72 78 L70 40 L96 64 Z"/><path d="M104 64 L130 40 L128 78 Z"/>
      <ellipse cx="80" cy="112" rx="11" ry="8"/><ellipse cx="120" cy="112" rx="11" ry="8"/>`),
  },
  {
    id: 'cat-bread',
    label: 'a cat in a slice of bread',
    art: svg(`<rect x="48" y="85" width="104" height="95" rx="8"/><circle cx="68" cy="84" r="26"/>
      <circle cx="132" cy="84" r="26"/><ellipse cx="100" cy="72" rx="40" ry="22"/>
      <path d="M50 72 L52 26 L80 58 Z"/><path d="M120 58 L148 26 L150 72 Z"/>`),
  },
  {
    id: 'lucky-cat',
    label: 'a lucky cat',
    art: svg(`<ellipse cx="95" cy="140" rx="48" ry="45"/><ellipse cx="95" cy="78" rx="44" ry="36"/>
      <path d="M58 62 L58 28 L84 48 Z"/><path d="M106 48 L132 28 L132 62 Z"/>
      ${limb('M128 110 L158 58', 20)}<circle cx="160" cy="50" r="17"/>
      <rect x="45" y="170" width="100" height="20" rx="6"/>`),
  },
  {
    id: 'leaping-cat',
    label: 'a leaping cat',
    art: svg(`<ellipse cx="100" cy="100" rx="58" ry="22" transform="rotate(-18 100 100)"/>
      <circle cx="158" cy="70" r="21"/><path d="M146 56 L148 30 L162 50 Z"/><path d="M164 50 L178 30 L180 60 Z"/>
      ${limb('M140 86 L188 100', 11)}${limb('M62 118 L14 140', 12)}${limb('M48 110 Q 18 88 24 58', 10)}`),
  },
  {
    id: 'shiba',
    label: 'a sitting Shiba Inu',
    art: svg(`<ellipse cx="108" cy="128" rx="42" ry="50"/><ellipse cx="80" cy="66" rx="30" ry="26"/>
      <ellipse cx="54" cy="76" rx="20" ry="12"/><path d="M62 50 L66 20 L84 44 Z"/><path d="M84 44 L100 22 L104 54 Z"/>
      <rect x="70" y="130" width="16" height="58" rx="6"/><rect x="90" y="135" width="16" height="53" rx="6"/>
      <ellipse cx="128" cy="160" rx="36" ry="28"/><ellipse cx="78" cy="188" rx="14" ry="7"/>
      <ellipse cx="142" cy="186" rx="22" ry="8"/><circle cx="150" cy="92" r="18"/>`),
  },
  {
    id: 'corgi',
    label: 'a corgi',
    art: svg(`<ellipse cx="105" cy="112" rx="62" ry="27"/><ellipse cx="48" cy="82" rx="23" ry="19"/>
      <ellipse cx="28" cy="90" rx="13" ry="8"/><path d="M36 70 L36 36 L54 64 Z"/><path d="M52 64 L64 34 L68 70 Z"/>
      <ellipse cx="62" cy="98" rx="20" ry="20"/><rect x="58" y="125" width="13" height="32" rx="4"/>
      <rect x="76" y="125" width="13" height="32" rx="4"/><rect x="126" y="125" width="13" height="32" rx="4"/>
      <rect x="144" y="125" width="13" height="32" rx="4"/><circle cx="165" cy="106" r="11"/>`),
  },
  {
    id: 'capybara',
    label: 'a capybara with an orange on its head',
    art: svg(`<ellipse cx="112" cy="118" rx="68" ry="40"/>
      <path d="M30 90 Q 28 78 45 76 L 78 80 L 85 125 L 40 130 Q 22 128 24 112 Z"/><circle cx="74" cy="78" r="7"/>
      <rect x="58" y="140" width="14" height="32" rx="5"/><rect x="78" y="142" width="14" height="30" rx="5"/>
      <rect x="134" y="142" width="14" height="30" rx="5"/><rect x="154" y="140" width="14" height="32" rx="5"/>
      <circle cx="55" cy="60" r="17"/>`),
  },
  {
    id: 'axolotl',
    label: 'an axolotl',
    art: svg(`<ellipse cx="100" cy="66" rx="44" ry="32"/>
      <ellipse cx="50" cy="42" rx="10" ry="19" transform="rotate(-45 50 42)"/><ellipse cx="44" cy="64" rx="10" ry="19" transform="rotate(-80 44 64)"/>
      <ellipse cx="50" cy="86" rx="10" ry="19" transform="rotate(-115 50 86)"/><ellipse cx="150" cy="42" rx="10" ry="19" transform="rotate(45 150 42)"/>
      <ellipse cx="156" cy="64" rx="10" ry="19" transform="rotate(80 156 64)"/><ellipse cx="150" cy="86" rx="10" ry="19" transform="rotate(115 150 86)"/>
      <ellipse cx="100" cy="124" rx="24" ry="36"/><path d="M84 150 Q 100 205 116 150 Z"/>
      ${limb('M80 112 L56 126', 11)}${limb('M120 112 L144 126', 11)}${limb('M82 146 L60 160', 11)}${limb('M118 146 L140 160', 11)}`),
  },
  {
    id: 'screaming-possum',
    label: 'a screaming possum',
    art: svg(`<ellipse cx="112" cy="112" rx="45" ry="30"/><ellipse cx="68" cy="100" rx="22" ry="20"/>
      <path d="M52 90 L12 80 L16 94 L52 102 Z"/><path d="M54 108 L18 124 L24 132 L60 118 Z"/>
      <circle cx="74" cy="80" r="10"/><rect x="84" y="128" width="11" height="28" rx="4"/>
      <rect x="100" y="130" width="11" height="26" rx="4"/><rect x="128" y="130" width="11" height="26" rx="4"/>
      <rect x="144" y="128" width="11" height="28" rx="4"/>${limb('M155 112 Q 190 122 186 156 Q 180 178 160 168', 9)}`),
  },
  {
    id: 'pigeon',
    label: 'a pigeon',
    art: svg(`<ellipse cx="112" cy="112" rx="50" ry="30" transform="rotate(15 112 112)"/>
      <ellipse cx="78" cy="100" rx="25" ry="28"/><circle cx="62" cy="62" r="17"/><path d="M50 70 L75 64 L92 100 L60 106 Z"/>
      <path d="M46 58 L28 66 L47 70 Z"/><path d="M150 115 L192 132 L188 146 L145 135 Z"/>
      ${limb('M98 138 L96 168', 5)}${limb('M112 138 L112 168', 5)}${limb('M88 168 L104 168', 5)}${limb('M104 168 L120 168', 5)}`),
  },
  {
    id: 'sitting-frog',
    label: 'a sitting frog',
    art: svg(`<ellipse cx="100" cy="128" rx="52" ry="44"/><ellipse cx="100" cy="88" rx="56" ry="32"/>
      <circle cx="70" cy="58" r="20"/><circle cx="130" cy="58" r="20"/>
      <ellipse cx="44" cy="164" rx="34" ry="18"/><ellipse cx="156" cy="164" rx="34" ry="18"/>
      ${limb('M80 150 L74 184', 14)}${limb('M120 150 L126 184', 14)}`),
  },
  {
    id: 'raving-crab',
    label: 'a raving crab',
    art: svg(`<ellipse cx="100" cy="125" rx="50" ry="28"/>${limb('M64 112 L42 66', 12)}${limb('M136 112 L158 66', 12)}
      <circle cx="40" cy="56" r="15"/><ellipse cx="31" cy="38" rx="8" ry="18" transform="rotate(-15 31 38)"/>
      <ellipse cx="50" cy="36" rx="8" ry="18" transform="rotate(15 50 36)"/>
      <circle cx="160" cy="56" r="15"/><ellipse cx="169" cy="38" rx="8" ry="18" transform="rotate(15 169 38)"/>
      <ellipse cx="150" cy="36" rx="8" ry="18" transform="rotate(-15 150 36)"/>
      ${limb('M60 128 L24 144', 7)}${limb('M62 136 L30 162', 7)}${limb('M70 144 L46 176', 7)}
      ${limb('M140 128 L176 144', 7)}${limb('M138 136 L170 162', 7)}${limb('M130 144 L154 176', 7)}
      ${limb('M88 102 L86 84', 6)}${limb('M112 102 L114 84', 6)}<circle cx="86" cy="80" r="7"/><circle cx="114" cy="80" r="7"/>`),
  },
  {
    id: 'rubber-duck',
    label: 'a rubber duck',
    art: svg(`<ellipse cx="110" cy="140" rx="65" ry="38"/><path d="M160 125 L190 96 L180 142 Z"/>
      <circle cx="78" cy="80" r="33"/><ellipse cx="40" cy="92" rx="20" ry="9"/>`),
  },
  {
    id: 'dancing-banana',
    label: 'a dancing banana',
    art: svg(`<path d="M80 20 Q 30 104 90 176 Q 114 188 128 170 Q 90 104 118 32 Q 106 6 80 20 Z"/>
      ${limb('M92 22 L98 6', 12)}${limb('M70 84 L28 58', 13)}${limb('M110 94 L160 72', 13)}
      <circle cx="26" cy="54" r="11"/><circle cx="164" cy="70" r="11"/>${limb('M92 168 L68 196', 13)}${limb('M116 168 L142 194', 13)}`),
  },
  {
    id: 'hot-dog-dog',
    label: 'a dachshund in a hot dog bun',
    art: svg(`<rect x="22" y="104" width="156" height="44" rx="22"/><rect x="30" y="86" width="140" height="28" rx="14"/>
      <circle cx="40" cy="78" r="22"/><ellipse cx="18" cy="86" rx="16" ry="10"/><ellipse cx="52" cy="92" rx="10" ry="20"/>
      ${limb('M168 90 Q 186 74 192 56', 10)}`),
  },
  {
    id: 'pixel-sunglasses',
    label: 'pixel sunglasses',
    art: svg(
      pixels(
        [
          '################',
          '################',
          '.######..######.',
          '.######..######.',
          '.######..######.',
          '.#####....#####.',
          '..###......###..',
        ],
        11,
        12,
        62
      )
    ),
  },
  {
    id: 'pixel-heart',
    label: 'a pixel heart',
    art: svg(pixels(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], 24, 16, 28)),
  },
  {
    id: 'pixel-sword',
    label: 'a pixel sword',
    art: svg(
      pixels(
        [
          '.........###',
          '........####',
          '.......####.',
          '......####..',
          '.....####...',
          '.#..####....',
          '.######.....',
          '..####......',
          '..####......',
          '.######.....',
          '###..##.....',
          '##..........',
        ],
        15,
        10,
        10
      )
    ),
  },
  {
    id: 'stonks-arrow',
    label: 'a stonks arrow',
    art: svg(`${limb('M22 168 L70 120 L100 145 L160 72', 24)}<path d="M128 52 L188 30 L176 94 Z"/>`),
  },
  {
    id: 'fidget-spinner',
    label: 'a fidget spinner',
    art: svg(`<circle cx="100" cy="108" r="28"/><circle cx="100" cy="46" r="32"/><circle cx="154" cy="139" r="32"/>
      <circle cx="46" cy="139" r="32"/><path d="M100 50 L150 136 L50 136 Z" stroke-width="34"/>`),
  },
  {
    id: 'bonk-bat',
    label: 'a bonk bat',
    art: svg(`${limb('M30 172 L110 92', 18)}${limb('M96 106 L152 50', 42)}<circle cx="28" cy="174" r="13"/>
      <path d="M170 8 L176 30 L196 22 L184 40 L200 52 L178 54 L180 76 L166 60 L152 72 L156 50 Z"/>`),
  },
  {
    id: 'moai',
    label: 'a moai',
    art: svg(`<path d="M62 14 L128 14 L134 56 L118 60 L152 96 L132 102 L136 122 L120 124 L126 142 L110 148
      L116 170 L150 172 L150 192 L50 192 L50 172 L62 168 Z"/>`),
  },
  {
    id: 't-pose',
    label: 'a T-pose',
    art: svg(`<circle cx="100" cy="30" r="19"/><rect x="78" y="52" width="44" height="72" rx="8"/>
      <rect x="8" y="54" width="184" height="18" rx="9"/><rect x="80" y="116" width="18" height="74" rx="8"/>
      <rect x="102" y="116" width="18" height="74" rx="8"/>`),
  },
  {
    id: 'dab',
    label: 'a dab',
    art: svg(`<circle cx="88" cy="52" r="18"/><rect x="76" y="70" width="40" height="66" rx="9" transform="rotate(8 96 102)"/>
      ${limb('M112 78 L182 26', 17)}${limb('M84 80 L58 62 L106 46', 17)}${limb('M90 130 L70 190', 18)}${limb('M108 130 L132 188', 18)}`),
  },
  {
    id: 'bodybuilder',
    label: 'a bodybuilder flexing',
    art: svg(`<circle cx="100" cy="40" r="18"/><path d="M58 62 L142 62 L122 140 L78 140 Z"/>
      ${limb('M66 68 L26 72', 22)}${limb('M134 68 L174 72', 22)}${limb('M26 72 L28 30', 18)}${limb('M174 72 L172 30', 18)}
      <circle cx="28" cy="24" r="13"/><circle cx="172" cy="24" r="13"/><circle cx="46" cy="58" r="17"/>
      <circle cx="154" cy="58" r="17"/>${limb('M88 138 L80 190', 22)}${limb('M112 138 L120 190', 22)}`),
  },
  {
    id: 'circus-seal',
    label: 'a seal balancing a ball',
    art: svg(`<path d="M70 190 Q 40 150 62 104 Q 74 80 96 66 L 112 76 Q 104 110 112 150 Q 120 178 150 190 Z"/>
      <ellipse cx="106" cy="58" rx="20" ry="16"/><ellipse cx="126" cy="64" rx="12" ry="8"/>
      <circle cx="128" cy="30" r="20"/>${limb('M96 120 L132 140', 14)}${limb('M120 186 L176 178', 14)}`),
  },
  {
    id: 'raccoon-in-a-bin',
    label: 'a raccoon in a bin',
    art: svg(`<path d="M50 105 L150 105 L140 192 L60 192 Z"/>
      <rect x="98" y="68" width="88" height="13" rx="6" transform="rotate(-25 142 75)"/>
      <ellipse cx="80" cy="86" rx="30" ry="22"/><path d="M56 74 L52 50 L72 66 Z"/><path d="M88 66 L102 48 L104 72 Z"/>
      <path d="M52 88 L30 96 L52 102 Z"/><ellipse cx="62" cy="104" rx="10" ry="7"/><ellipse cx="98" cy="104" rx="10" ry="7"/>`),
  },
  {
    id: 'hanging-sloth',
    label: 'a sloth hanging from a branch',
    art: svg(`<rect x="4" y="28" width="192" height="16" rx="8"/><ellipse cx="108" cy="98" rx="56" ry="30"/>
      ${limb('M72 86 L60 38', 16)}${limb('M92 80 L90 38', 16)}${limb('M132 80 L130 38', 16)}${limb('M152 88 L160 38', 16)}
      <circle cx="52" cy="118" r="24"/>`),
  },
  {
    id: 'stretching-cat',
    label: 'a stretching cat',
    art: svg(`${limb('M44 146 Q 96 118 150 96', 36)}<circle cx="38" cy="150" r="21"/>
      <path d="M24 140 L18 116 L36 132 Z"/><path d="M42 130 L52 110 L56 136 Z"/>${limb('M52 164 L14 184', 11)}
      ${limb('M150 100 L154 184', 13)}${limb('M136 106 L130 184', 13)}${limb('M162 92 Q 188 60 176 28', 11)}`),
  },
];

const [outPath = '', reportPath = ''] = process.argv.slice(2);
const tracer = await openTracer();
const outlines: Outline[] = [];
const rejected: Rejection[] = [];
for (const meme of MEMES) {
  const id = `meme-${meme.id}`;
  const rings = await tracer.trace(meme.art);
  const problem = problemWith(rings);
  if (problem) rejected.push({ id, label: meme.label, reason: problem });
  else outlines.push({ id, label: meme.label, category: 'meme', rings });
}
await tracer.close();

writeFileSync(outPath, JSON.stringify(outlines));
writeFileSync(reportPath, JSON.stringify(rejected, null, 1));
console.log(`${MEMES.length} memes: ${outlines.length} kept, ${rejected.length} rejected`);
