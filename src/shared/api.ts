import type { Cut } from './geometry';

/** The day Halve It #1 was posted. */
export const FIRST_DATE = '2026-11-17';

const DAY_MS = 86_400_000;

export const utcDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, days: number): string =>
  utcDate(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);

export const puzzleNumber = (date: string): number =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${FIRST_DATE}T00:00:00Z`)) / DAY_MS) + 1;

export const isDateString = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

export const prettyDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

/** How far a cut landed from a perfect 50/50, in percentage points. */
export const errorOf = (leftPct: number): number => Math.round(Math.abs(50 - leftPct) * 10) / 10;

export type Grade = 'great' | 'good' | 'okay' | 'rough';

export const gradeOf = (error: number): Grade =>
  error < 1 ? 'great' : error < 3 ? 'good' : error < 6 ? 'okay' : 'rough';

export const GRADE_EMOJI: Record<Grade, string> = {
  great: '🟩',
  good: '🟨',
  okay: '🟧',
  rough: '🟥',
};

export const totalError = (shares: readonly number[]): number =>
  Math.round(shares.reduce((sum, s) => sum + errorOf(s), 0) * 10) / 10;

export const formatPct = (n: number): string => n.toFixed(1);

export type DayResult = {
  cuts: Cut[];
  /** Share of each shape left of the cut, 0..100. */
  shares: number[];
  /** Sum of the per-shape errors. Lower is better. */
  total: number;
  shared: boolean;
};

export type InitResponse = {
  date: string;
  number: number;
  /** False when this post's puzzle is no longer the live one. */
  live: boolean;
  username: string | null;
  result: DayResult | null;
  streak: number;
  players: number;
  /** Someone who challenged this player to today's puzzle. */
  rival: Rival | null;
};

export type Rival = { by: string; total: number };

/** Most friends one player may challenge per puzzle. */
export const CHALLENGE_LIMIT = 5;

export const isUsername = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{3,20}$/.test(value);

export type LookupResponse = { name: string };

export type ChallengeRequest = { to: string };

export type ChallengeResponse = { to: string; remaining: number };

export type LeaderRow = { name: string; total: number };

export type ResultsResponse = {
  result: DayResult;
  /** 1-based; null when the result was not saved (logged out). */
  rank: number | null;
  players: number;
  average: number | null;
  streak: number;
  top: LeaderRow[];
  /** Share of other players this result beat, 0..100; null until someone else plays. */
  sharperThan: number | null;
  /** Whether the player joined the subreddit from the game. */
  joined: boolean;
};

export const untilNextPuzzle = (now = Date.now()): string => {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 5);
  const minutes = Math.max(1, Math.round((next - now) / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

export type SubmitRequest = { cuts: Cut[] };

export type ApiError = { status: 'error'; message: string };
