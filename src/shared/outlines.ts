/**
 * The pool of recognisable outlines (two countries and hundreds of everyday
 * things) and the schedule that deals five of them a day. Built by the tools
 * in tools/silhouettes; only the server loads it.
 *
 * Frozen once days have been played from it: changing the pool or its order
 * changes the schedule of every day not yet saved.
 */
import { type Ring, type Shape, isShape } from './geometry';
import pool from './outlines.json';
import { shuffled } from './random';
import { SILHOUETTE_LABELS } from './silhouettes';

export type Outline = {
  id: string;
  /** What players are told it is: "It's a corgi". */
  label: string;
  /** At most one outline from each category a day (a Unicode emoji subgroup, or "country"). */
  category: string;
  /** Unit-sized outline, y pointing down. */
  rings: Ring[];
  /** Outlines too alike to appear on the same day. */
  alike: string[];
};

const toOutline = (entry: (typeof pool)[number]): Outline => {
  const shape = { kind: 'outline', rings: entry.rings };
  if (!isShape(shape)) throw new Error(`Outline ${entry.id} has unreadable rings`);
  return { id: entry.id, label: entry.label, category: entry.category, rings: shape.rings, alike: entry.alike };
};

export const OUTLINES: readonly Outline[] = pool.map(toOutline);

const byId = new Map(OUTLINES.map((o) => [o.id, o]));

/** What players are told a shape is ("a corgi", "Australia"), or null for abstract shapes. */
export const shapeLabel = (shape: Shape): string | null =>
  shape.name ? (byId.get(shape.name)?.label ?? SILHOUETTE_LABELS[shape.name] ?? shape.name) : null;

export const OUTLINES_PER_DAY = 5;
/** An outline used on one day can't come back until this many days later. */
export const RETURN_AFTER_DAYS = 31;

/**
 * Deals the outlines in shuffled rounds: each round is the whole pool in a
 * fresh seeded order. Each day takes the next outlines that fit the day's
 * rules; anything that doesn't fit today waits in line for a later day.
 */
const schedule: Outline[][] = [];
const waiting: Outline[] = [];
const lastUsed = new Map<string, number>();
let round = 0;
let dealt: Outline[] = [];

const nextFromRounds = (): Outline => {
  if (dealt.length === 0) dealt = shuffled(OUTLINES, `outlines:${round++}`);
  const next = dealt.shift();
  if (!next) throw new Error('The outline pool is empty');
  return next;
};

const fits = (outline: Outline, day: number, picks: readonly Outline[]): boolean => {
  const used = lastUsed.get(outline.id);
  if (used !== undefined && day - used < RETURN_AFTER_DAYS) return false;
  return picks.every((p) => p.category !== outline.category && !p.alike.includes(outline.id));
};

const dealDay = (day: number): Outline[] => {
  const picks: Outline[] = [];
  // Outlines left waiting go first, in the order they were dealt.
  for (let i = 0; i < waiting.length && picks.length < OUTLINES_PER_DAY; ) {
    const outline = waiting[i];
    if (outline && fits(outline, day, picks)) {
      picks.push(outline);
      waiting.splice(i, 1);
    } else {
      i++;
    }
  }
  while (picks.length < OUTLINES_PER_DAY) {
    const outline = nextFromRounds();
    if (fits(outline, day, picks)) picks.push(outline);
    else waiting.push(outline);
  }
  for (const outline of picks) lastUsed.set(outline.id, day);
  return picks;
};

/** The five outlines for a day, counted from the first day outlines were used (day 0). */
export const outlinesForDay = (day: number): Outline[] => {
  if (day < 0) throw new Error(`No outlines before the first outline day (asked for day ${day})`);
  while (schedule.length <= day) schedule.push(dealDay(schedule.length));
  return schedule[day] ?? [];
};
