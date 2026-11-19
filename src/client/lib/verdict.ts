/**
 * The line under the score on the result card. The number is always the same
 * honest statistic; the phrase after it changes day to day and matches how
 * well the player did. The pick comes from the player, the day and their
 * score, so it stays the same when they reopen the post but changes with a
 * new result. Phrases are kept short so the line fits on a phone.
 */

/** First player of the day: nobody to compare with yet. */
const FIRST = [
  'You set the bar. Everyone’s chasing you.',
  'First cut of the day. Make them chase it.',
  'You opened the board. Top that, everyone.',
  'First on the mat. The bar is yours.',
  'Nobody else yet. You’re the one to beat.',
];

/** Top 10%. */
const TOP = [
  'Surgeon’s hands.',
  'Razor sharp.',
  'Barely a crumb off.',
  'That’s a steady hand.',
  'Hard to beat that.',
  'Precision cutting.',
  'Ruler-straight.',
];

/** Better than half the players. */
const UPPER = [
  'Nicely done.',
  'Clean work.',
  'Better than most.',
  'Solid cutting.',
  'A steady hand today.',
  'Sharp eye.',
  'Keep it up tomorrow.',
];

/** Behind half the players, but not by much. */
const LOWER = [
  'So close to the pack.',
  'Not bad. Not halves.',
  'Sharpen up for tomorrow.',
  'Within reach.',
  'Tomorrow’s yours.',
  'Nearly there.',
];

/** Bottom quarter. */
const BOTTOM = [
  'Tomorrow’s yours.',
  'Shake it off.',
  'Fresh shapes tomorrow.',
  'Rough day on the mat.',
  'Even pros miss.',
  'Every cut’s a lesson.',
  'Comeback starts tomorrow.',
];

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const pick = (list: readonly string[], seed: string): string => list[hash(seed) % list.length] ?? list[0] ?? '';

/**
 * @param sharperThan share of other players beaten, 0..100, or null when nobody else has played
 * @param seed something unique to this player and day, e.g. date and username
 */
export const verdictLine = (sharperThan: number | null, seed: string): string => {
  if (sharperThan === null) return pick(FIRST, seed);
  if (sharperThan >= 90) return `Sharper than ${sharperThan}% of players. ${pick(TOP, seed)}`;
  if (sharperThan >= 50) return `Sharper than ${sharperThan}% of players. ${pick(UPPER, seed)}`;
  const behind = `${100 - sharperThan}% of players cut closer.`;
  return `${behind} ${pick(sharperThan >= 25 ? LOWER : BOTTOM, seed)}`;
};
