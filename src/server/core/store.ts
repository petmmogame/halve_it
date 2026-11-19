import { redis } from '@devvit/web/server';
import {
  FIRST_DATE,
  addDays,
  type DayResult,
  type LeaderRow,
  type ResultsResponse,
  SHAPES_PER_DAY,
} from '../../shared/api';
import { type Cut, type Shape, isCut } from '../../shared/geometry';
import { shapesForDate } from '../../shared/shapes';

/**
 * Everything stored about players expires 30 days after it was last written,
 * as the Devvit Rules recommend, so data from deleted accounts never lingers.
 */
export const RETENTION_SECONDS = 60 * 60 * 24 * 30;

const keys = {
  results: (date: string) => `day:${date}:results`,
  board: (date: string) => `day:${date}:board`,
  sum: (date: string) => `day:${date}:sum`,
  user: (userId: string) => `user:${userId}`,
  /** The day's five shapes as JSON. Not player data, so kept without expiry. */
  puzzle: (date: string) => `puzzle:${date}`,
  /** Each player's one cut on shape `index`, saved as it is made: userId → JSON cut. */
  shapeCuts: (date: string, index: number) => `day:${date}:shape:${index}`,
};

const shapeIndexes = Array.from({ length: SHAPES_PER_DAY }, (_, i) => i);

/** Keys from features that no longer exist, still swept up by the retention job. */
const legacyDayKeys = (date: string): string[] => [
  ...Array.from({ length: 5 }, (_, i) => `day:${date}:cuts:${i}`),
];

const dayKeys = (date: string): string[] => [
  keys.results(date),
  keys.board(date),
  keys.sum(date),
  ...shapeIndexes.map((i) => keys.shapeCuts(date, i)),
];

const keep = async (...names: string[]): Promise<void> => {
  await Promise.all(names.map((name) => redis.expire(name, RETENTION_SECONDS)));
};

const parsePuzzle = (raw: string, date: string): Shape[] => {
  try {
    const shapes: Shape[] = JSON.parse(raw);
    return shapes;
  } catch (error) {
    throw new Error(`Unreadable saved puzzle for ${date}`, { cause: error });
  }
};

/**
 * The day's shapes. Made from the date the first time they're needed, then kept
 * for good, so a later change to the generator can never alter a puzzle people
 * have already played.
 */
export const getPuzzle = async (date: string): Promise<Shape[]> => {
  const saved = await redis.get(keys.puzzle(date));
  if (saved) return parsePuzzle(saved, date);
  await redis.set(keys.puzzle(date), JSON.stringify(shapesForDate(date)), { nx: true });
  // Another request may have saved it first; the saved copy is the one that counts.
  const stored = await redis.get(keys.puzzle(date));
  if (!stored) throw new Error(`Could not save the puzzle for ${date}`);
  return parsePuzzle(stored, date);
};

export const getResult = async (date: string, userId: string): Promise<DayResult | null> => {
  const raw = await redis.hGet(keys.results(date), userId);
  if (!raw) return null;
  try {
    const parsed: DayResult = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
};

const parseCut = (raw: string | null | undefined): Cut | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isCut(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

/** The cuts a player has made today, in order, stopping at the first shape not yet cut. */
export const getProgress = async (date: string, userId: string): Promise<Cut[]> => {
  const stored = await Promise.all(shapeIndexes.map((i) => redis.hGet(keys.shapeCuts(date, i), userId)));
  const progress: Cut[] = [];
  for (const raw of stored) {
    const cut = parseCut(raw);
    if (!cut) break;
    progress.push(cut);
  }
  return progress;
};

/**
 * Saves a player's cut on one shape. hSetNX makes the first cut the only one
 * that counts, so reloading can't buy a second try; returns the cut that stands.
 */
export const saveCut = async (date: string, userId: string, index: number, cut: Cut): Promise<Cut> => {
  const key = keys.shapeCuts(date, index);
  const fresh = await redis.hSetNX(key, userId, JSON.stringify(cut));
  await keep(key);
  if (fresh) return cut;
  const stored = parseCut(await redis.hGet(key, userId));
  if (!stored) throw new Error(`Unreadable saved cut for ${userId} on ${date} shape ${index}`);
  return stored;
};

export const markShared = async (date: string, userId: string, result: DayResult): Promise<void> => {
  await redis.hSet(keys.results(date), { [userId]: JSON.stringify({ ...result, shared: true }) });
};

export const playerCount = (date: string): Promise<number> => redis.zCard(keys.board(date));

/** Current streak as of `currentDate`; a streak survives until a full day is missed. */
export const getStreak = async (userId: string, currentDate: string): Promise<number> => {
  const [last, streak] = await redis.hMGet(keys.user(userId), ['last', 'streak']);
  if (!last || !streak) return 0;
  return last >= addDays(currentDate, -1) ? Number(streak) || 0 : 0;
};

const bumpStreak = async (userId: string, date: string): Promise<void> => {
  const [last, streak] = await redis.hMGet(keys.user(userId), ['last', 'streak']);
  if (last === date) return;
  // Catching up on an older post must not rewind the streak.
  if (last && last > date) return;
  const next = last === addDays(date, -1) ? (Number(streak) || 0) + 1 : 1;
  await redis.hSet(keys.user(userId), { last: date, streak: String(next) });
};

export const saveResult = async (
  date: string,
  userId: string,
  username: string,
  result: DayResult,
  live: boolean
): Promise<void> => {
  // hSetNX makes the first submission the only one that counts.
  const fresh = await redis.hSetNX(keys.results(date), userId, JSON.stringify(result));
  if (!fresh) return;

  await redis.zAdd(keys.board(date), { member: username, score: Math.round(result.total * 10) });
  await redis.incrBy(keys.sum(date), Math.round(result.total * 10));
  if (live) await bumpStreak(userId, date);
  // Playing refreshes the 30-day clock on the player's streak and on the day.
  await keep(...dayKeys(date), keys.user(userId));
};

export const buildResults = async (
  date: string,
  result: DayResult,
  user: { id: string; name: string } | null,
  currentDate: string
): Promise<ResultsResponse> => {
  const board = keys.board(date);
  const [players, sum, rank, leaders, streak, prefs] = await Promise.all([
    redis.zCard(board),
    redis.get(keys.sum(date)),
    user ? redis.zRank(board, user.name) : Promise.resolve(undefined),
    redis.zRange(board, 0, 9, { by: 'rank' }),
    user ? getStreak(user.id, currentDate) : Promise.resolve(0),
    user ? redis.hMGet(keys.user(user.id), ['joined']) : Promise.resolve([]),
  ]);
  const top: LeaderRow[] = leaders.map((row) => ({ name: row.member, total: row.score / 10 }));

  // Everyone ranked below the player cut less cleanly. Worked out from the rank
  // alone, so this stays one cheap lookup however many people play.
  const others = players - 1;
  const worse = rank === undefined ? 0 : players - rank - 1;
  return {
    result,
    rank: rank === undefined ? null : rank + 1,
    players,
    average: players > 0 && sum ? Math.round(Number(sum) / players) / 10 : null,
    streak,
    top,
    sharperThan: rank !== undefined && others > 0 ? Math.round((worse / others) * 100) : null,
    joined: prefs[0] === '1',
  };
};

export const markJoined = async (userId: string): Promise<void> => {
  await redis.hSet(keys.user(userId), { joined: '1' });
  await keep(keys.user(userId));
};

/** Days back the daily sweep looks: one more than the retention period. */
const SWEEP_DAYS = 31;

/**
 * Daily sweep: makes sure every recently stored day, and every player who
 * played on it, is on the 30-day clock. Catches data written before expiry
 * was in place. Anything older has already expired, so the sweep stays the
 * same size however long the game runs.
 */
export const applyRetention = async (today: string): Promise<void> => {
  const from = addDays(today, -SWEEP_DAYS);
  for (let date = from < FIRST_DATE ? FIRST_DATE : from; date <= today; date = addDays(date, 1)) {
    const players = await redis.hKeys(keys.results(date));
    await keep(...dayKeys(date), ...legacyDayKeys(date), ...players.map((id) => keys.user(id)));
  }
};

/** Testing aid: forgets a player's cuts and result for a date so they can play it again. */
export const resetResult = async (date: string, userId: string, username: string): Promise<boolean> => {
  const cleared = await Promise.all(shapeIndexes.map((i) => redis.hDel(keys.shapeCuts(date, i), [userId])));
  const result = await getResult(date, userId);
  if (!result) return cleared.some((n) => n > 0);

  await redis.hDel(keys.results(date), [userId]);
  await redis.zRem(keys.board(date), [username]);
  await redis.incrBy(keys.sum(date), -Math.round(result.total * 10));

  // Undo the streak step this result earned, so replaying doesn't inflate it.
  const [last, streak] = await redis.hMGet(keys.user(userId), ['last', 'streak']);
  if (last === date) {
    const before = (Number(streak) || 1) - 1;
    if (before > 0) {
      await redis.hSet(keys.user(userId), { last: addDays(date, -1), streak: String(before) });
    } else {
      await redis.hDel(keys.user(userId), ['last', 'streak']);
    }
  }
  return true;
};

/** Made-up players for testing how the results screen copes with a big crowd. */
const FAKE_PREFIX = 'test_cutter_';

const fakeLadder = (count: number): { member: string; score: number }[] => {
  // A fixed seed, so clearing can recompute exactly what was added.
  let seed = 20261117;
  const random = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => {
    // Totals spread like real play: most people a few points off per shape, a long tail of rough days.
    const normal = Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
    const total = Math.min(80, Math.max(0.3, Math.exp(Math.log(9) + 0.6 * normal)));
    return { member: `${FAKE_PREFIX}${String(i + 1).padStart(5, '0')}`, score: Math.round(total * 10) };
  });
};

/** Testing aid: adds made-up players to a day's leaderboard. */
export const seedLadder = async (date: string, count: number): Promise<number> => {
  const rows = fakeLadder(count);
  for (let i = 0; i < rows.length; i += 500) await redis.zAdd(keys.board(date), ...rows.slice(i, i + 500));
  await redis.incrBy(keys.sum(date), rows.reduce((sum, row) => sum + row.score, 0));
  await keep(...dayKeys(date));
  return rows.length;
};

/** Testing aid: removes the made-up players again, leaving real results alone. */
export const clearLadder = async (date: string, count: number): Promise<number> => {
  const rows = fakeLadder(count);
  let removed = 0;
  let total = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500);
    const scores = await Promise.all(batch.map((row) => redis.zScore(keys.board(date), row.member)));
    const present = batch.filter((_, j) => scores[j] !== undefined);
    if (present.length === 0) continue;
    removed += await redis.zRem(keys.board(date), present.map((row) => row.member));
    total += present.reduce((sum, row) => sum + row.score, 0);
  }
  if (total) await redis.incrBy(keys.sum(date), -total);
  return removed;
};
