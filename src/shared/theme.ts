/**
 * Paper colour pairs. The game uses HOUSE_PALETTE every day; the full list is
 * kept for switching back to a different pair per day. All colours are light
 * enough for dark ink text on top (at least 7:1) and bright enough to stand out
 * on the deep indigo cutting mat.
 */
export type Palette = { name: string; a: string; b: string };

export const PALETTES: readonly Palette[] = [
  { name: 'cream & sky', a: '#F6EEDB', b: '#9FD6EA' },
  { name: 'peach & mint', a: '#FFC6A5', b: '#A9E8CF' },
  { name: 'lemon & lilac', a: '#F8E27C', b: '#CDB9F5' },
  { name: 'blush & ice', a: '#FFB8C6', b: '#A2E4DF' },
  { name: 'sand & periwinkle', a: '#EFD9B4', b: '#B2C4FF' },
  { name: 'apricot & seafoam', a: '#FFD18C', b: '#B6EAC6' },
  { name: 'butter & rose', a: '#FFF0A6', b: '#F7B5C8' },
  { name: 'pistachio & coral', a: '#CDEBA0', b: '#FFB49E' },
];

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** The house colours, used every day: the pair from puzzle #1. */
export const HOUSE_PALETTE: Palette = { name: 'sand & periwinkle', a: '#EFD9B4', b: '#B2C4FF' };

/** Set to true to give each day its own pair from PALETTES instead. */
const ROTATE_DAILY = false;

export const paletteForDate = (date: string): Palette =>
  ROTATE_DAILY ? (PALETTES[hash(`palette:${date}`) % PALETTES.length] ?? HOUSE_PALETTE) : HOUSE_PALETTE;
