import { paletteForDate } from '../../shared/theme';

/** Paints the page in the day's paper colours. */
export const applyPalette = (date: string): void => {
  const { a, b } = paletteForDate(date);
  const root = document.documentElement.style;
  root.setProperty('--paper-a', a);
  root.setProperty('--paper-b', b);
};
