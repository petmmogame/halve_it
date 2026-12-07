import { redis } from '@devvit/web/server';
import {
  addDays,
  type Badge,
  type DayResult,
  errorOf,
  isBadge,
  type LeaderRow,
  type ResultsResponse,
  SHAPES_PER_DAY,
} from '../../shared/api';
import { type Cut, type Shape, isCut, isShape } from '../../shared/geometry';
import { shapesForDate } from '../../shared/shapes';

/**
 * Everything stored about players expires 30 days after it was last written,
 * as the Devvit Rules recommend, so data from deleted accounts never lingers.
 */
export const RETENTION_SECONDS = 60 * 60 * 24 * 30;

/**
 * Where a puzzle's results live: \`day:<date>\` for the daily puzzle,
 * \`challenge:<postId>\` for one a player made. Every result, cut and
 * leaderboard key starts with it.
 */
export type Scope = string;
export const dailyScope = (date: string): Scope => `day:${date}`;
export const challengeScope = (postId: string): Scope => `challenge:${postId}`;

const keys = {
  results: (scope: Scope) => `${scope}:results`,
  board: (scope: Scope) => `${scope}:board`,
  sum: (scope: Scope) => `${scope}:sum`,
  /** Each player's one cut on shape \`index\`, saved as it is made: userId → JSON cut. */
  shapeCuts: (scope: Scope, index: number) => `${scope}:shape:${index}`,
  user: (userId: string) => `user:${userId}`,
  /** The day's five shapes as JSON. Not player data, so kept without expiry. */
  puzzle: (date: string) => `puzzle:${date}`,
  /** A player-made challenge: its creator and five shapes. Player data, so it expires. */
  challenge: (postId: string) => `challenge:${postId}`,
  /** Who has reported a challenge: userId → '1'. */
  flags: (postId: string) => `challenge:${postId}:flags`,
  /** Players who posted a challenge on a date (userId → '1'), so each may post one a day. */
  created: (date: string) => `created:${date}`,
  /** Challenge posts by when they were posted (ms); entries are dropped once the challenge has ended. */
  challenges: 'challenges',
  /** A player's Reddit avatar URL as last looked up, or NO_AVATAR. */
  avatar: (username: string) => `avatar:${username}`,
  /** Set once a finished day's podium has been credited, so it is never credited twice. */
  podium: (date: string) => `podium:${date}`,
};

const shapeIndexes = Array.from({ length: SHAPES_PER_DAY }, (_, i) => i);

const scopeKeys = (scope: Scope): string[] => [
  keys.results(scope),
  keys.board(scope),
  keys.sum(scope),
  ...shapeIndexes.map((i) => keys.shapeCuts(scope, i)),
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

export const getResult = async (scope: Scope, userId: string): Promise<DayResult | null> => {
  const raw = await redis.hGet(keys.results(scope), userId);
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

/** The cuts a player has made on a puzzle, in order, stopping at the first shape not yet cut. */
export const getProgress = async (scope: Scope, userId: string): Promise<Cut[]> => {
  const stored = await Promise.all(shapeIndexes.map((i) => redis.hGet(keys.shapeCuts(scope, i), userId)));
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
export const saveCut = async (scope: Scope, userId: string, index: number, cut: Cut): Promise<Cut> => {
  const key = keys.shapeCuts(scope, index);
  const fresh = await redis.hSetNX(key, userId, JSON.stringify(cut));
  await keep(key);
  if (fresh) return cut;
  const stored = parseCut(await redis.hGet(key, userId));
  if (!stored) throw new Error(`Unreadable saved cut for ${userId} on ${scope} shape ${index}`);
  return stored;
};

/** Which of these days' official games the player has finished, in the same order. */
export const finishedDays = (userId: string, dates: string[]): Promise<boolean[]> =>
  Promise.all(dates.map(async (date) => Boolean(await redis.hGet(keys.results(dailyScope(date)), userId))));

export const markShared = async (scope: Scope, userId: string, result: DayResult): Promise<void> => {
  await redis.hSet(keys.results(scope), { [userId]: JSON.stringify({ ...result, shared: true }) });
};

export const playerCount = (scope: Scope): Promise<number> => redis.zCard(keys.board(scope));

/** Who holds the lowest total on a puzzle's leaderboard, or null before anyone has finished it. */
export const leaderOf = async (scope: Scope): Promise<{ name: string; total: number } | null> => {
  const [first] = await redis.zRange(keys.board(scope), 0, 0, { by: 'rank' });
  return first ? { name: first.member, total: first.score / 10 } : null;
};


/** Current streak as of \`currentDate\`; a streak survives until a full day is missed. */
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

/**
 * Records a finished round. \`streakDate\` is the day it counts towards, for
 * today's daily puzzle only; past days and players' challenges never touch the streak.
 */
export const saveResult = async (
  scope: Scope,
  userId: string,
  username: string,
  result: DayResult,
  streakDate: string | null
): Promise<void> => {
  // hSetNX makes the first submission the only one that counts.
  const fresh = await redis.hSetNX(keys.results(scope), userId, JSON.stringify(result));
  if (!fresh) return;

  await redis.zAdd(keys.board(scope), { member: username, score: Math.round(result.total * 10) });
  await redis.incrBy(keys.sum(scope), Math.round(result.total * 10));
  if (streakDate) await bumpStreak(userId, streakDate);
  const perfect = result.shares.some((share) => errorOf(share) === 0);
  await redis.hSet(keys.user(userId), { played: '1', ...(perfect ? { perfect: '1' } : {}) });
  // Playing refreshes the 30-day clock on the player's streak and on the puzzle's results.
  await keep(...scopeKeys(scope), keys.user(userId));
};

export const buildResults = async (
  scope: Scope,
  result: DayResult,
  user: { id: string; name: string } | null,
  currentDate: string
): Promise<Omit<ResultsResponse, 'flairs' | 'newFlair' | 'next' | 'canCreate'>> => {
  const board = keys.board(scope);
  const [players, sum, rank, leaders, streak, prefs] = await Promise.all([
    redis.zCard(board),
    redis.get(keys.sum(scope)),
    user ? redis.zRank(board, user.name) : Promise.resolve(undefined),
    redis.zRange(board, 0, 9, { by: 'rank' }),
    user ? getStreak(user.id, currentDate) : Promise.resolve(0),
    user ? redis.hMGet(keys.user(user.id), ['joined']) : Promise.resolve([]),
  ]);
  const top: LeaderRow[] = leaders.map((row) => ({ name: row.member, total: row.score / 10 }));
  return {
    result,
    rank: rank === undefined ? null : rank + 1,
    players,
    average: players > 0 && sum ? Math.round(Number(sum) / players) / 10 : null,
    streak,
    top,
    joined: prefs[0] === '1',
  };
};

export const markJoined = async (userId: string): Promise<void> => {
  await redis.hSet(keys.user(userId), { joined: '1' });
  await keep(keys.user(userId));
};

/* ---------------------------------------------------------------- */
/* Badges                                                            */
/* ---------------------------------------------------------------- */

/** What a player has done towards badges, from their record (which expires like the rest). */
export type BadgeRecord = {
  played: boolean;
  perfect: boolean;
  created: boolean;
  /** Days they finished first. */
  wins: number;
  silver: boolean;
  bronze: boolean;
  wearing: Badge | null;
  /** Earned badges the player has already seen in the flair sheet. */
  seen: Badge[];
};

export const getBadgeRecord = async (userId: string): Promise<BadgeRecord> => {
  const [played, perfect, created, wins, silver, bronze, wearing, seen] = await redis.hMGet(keys.user(userId), [
    'played',
    'perfect',
    'created',
    'wins',
    'silver',
    'bronze',
    'wearing',
    'seen',
  ]);
  return {
    played: played === '1',
    perfect: perfect === '1',
    created: created === '1',
    wins: Number(wins) || 0,
    silver: silver === '1',
    bronze: bronze === '1',
    wearing: isBadge(wearing) ? wearing : null,
    seen: (seen ?? '').split(',').filter(isBadge),
  };
};

/** Remembers the badges a player has seen, so only ones earned later count as new. */
export const markBadgesSeen = async (userId: string, badges: Badge[]): Promise<void> => {
  await redis.hSet(keys.user(userId), { seen: badges.join(',') });
  await keep(keys.user(userId));
};

/** Records that a player posted a challenge of their own. */
export const markCreated = async (userId: string): Promise<void> => {
  await redis.hSet(keys.user(userId), { created: '1' });
  await keep(keys.user(userId));
};

export const setWearing = async (userId: string, badge: Badge): Promise<void> => {
  await redis.hSet(keys.user(userId), { wearing: badge });
  await keep(keys.user(userId));
};

export type Place = 1 | 2 | 3;
export type PodiumPlace = { name: string; place: Place };

const asPlace = (n: number): Place | null => (n === 1 || n === 2 || n === 3 ? n : null);

/**
 * A finished day's top three, with players on the same score sharing a place,
 * or null if that day has already been credited. Claiming it first means a
 * repeated or overlapping daily job can never credit a win twice.
 */
export const claimPodium = async (date: string): Promise<PodiumPlace[] | null> => {
  const key = keys.podium(date);
  if (!(await redis.set(key, '1', { nx: true }))) return null;
  await redis.expire(key, 60 * 60 * 24 * 3);
  const rows = await redis.zRange(keys.board(dailyScope(date)), 0, 9, { by: 'rank' });
  return rows.flatMap((row) => {
    const place = asPlace(1 + rows.filter((other) => other.score < row.score).length);
    return place ? [{ name: row.member, place }] : [];
  });
};

/** Credits a podium place to a player: a win for first, the medal for second or third. */
export const recordPlace = async (userId: string, place: Place): Promise<void> => {
  if (place === 1) await redis.hIncrBy(keys.user(userId), 'wins', 1);
  else await redis.hSet(keys.user(userId), { [place === 2 ? 'silver' : 'bronze']: '1' });
  await keep(keys.user(userId));
};

/* ---------------------------------------------------------------- */
/* Player-made challenges                                            */
/* ---------------------------------------------------------------- */

export type Challenge = { creator: string; title: string | null; createdDate: string; shapes: Shape[] };

/** Stores a challenge. It ends 30 days after it was posted: playing it doesn't extend that. */
export const saveChallenge = async (postId: string, challenge: Challenge): Promise<void> => {
  await redis.set(keys.challenge(postId), JSON.stringify(challenge));
  await keep(keys.challenge(postId));
  const now = Date.now();
  await redis.zAdd(keys.challenges, { member: postId, score: now });
  await redis.zRemRangeByScore(keys.challenges, 0, now - RETENTION_SECONDS * 1000);
  await keep(keys.challenges);
};

/** Saved in place of a URL for players with no Reddit avatar, so they aren't looked up on every view. */
const NO_AVATAR = 'none';
/** Players change their avatars, so a looked-up one is kept for a day. */
const AVATAR_SECONDS = 60 * 60 * 24;

/** A player's saved avatar: a URL, null for none, or undefined when it hasn't been looked up lately. */
export const getSavedAvatar = async (username: string): Promise<string | null | undefined> => {
  const saved = await redis.get(keys.avatar(username));
  return saved === undefined ? undefined : saved === NO_AVATAR ? null : saved;
};

export const saveAvatar = async (username: string, url: string | null): Promise<void> => {
  await redis.set(keys.avatar(username), url ?? NO_AVATAR);
  await redis.expire(keys.avatar(username), AVATAR_SECONDS);
};

/** How many of the newest challenges are looked through for one the player can play. */
const CHALLENGES_TO_SCAN = 50;

/**
 * The newest challenge, other than the post being viewed, that the player
 * didn't make and hasn't finished. Logged-out players' results aren't saved,
 * so for them only the post being viewed is ruled out.
 */
export const challengeToPlay = async (
  user: { id: string; name: string } | null,
  viewing: string | undefined
): Promise<string | null> => {
  const newest = await redis.zRange(keys.challenges, 0, CHALLENGES_TO_SCAN - 1, { by: 'rank', reverse: true });
  const postIds = newest.map((entry) => entry.member).filter((postId) => postId !== viewing);
  const finished = user
    ? await Promise.all(postIds.map((postId) => redis.hGet(keys.results(challengeScope(postId)), user.id)))
    : [];
  for (const [i, postId] of postIds.entries()) {
    if (finished[i]) continue;
    const challenge = await getChallenge(postId);
    if (challenge && challenge.creator !== user?.name) return postId;
  }
  return null;
};

/** A challenge, or null once it has ended (expired) or never existed. */
export const getChallenge = async (postId: string): Promise<Challenge | null> => {
  const raw = await redis.get(keys.challenge(postId));
  if (!raw) return null;
  try {
    const parsed: { creator?: unknown; title?: unknown; createdDate?: unknown; shapes?: unknown } = JSON.parse(raw);
    const { creator, title, createdDate, shapes } = parsed;
    if (typeof creator !== 'string' || typeof createdDate !== 'string' || !Array.isArray(shapes)) return null;
    if (!shapes.every(isShape)) return null;
    // Challenges posted before titles existed have none.
    return { creator, title: typeof title === 'string' ? title : null, createdDate, shapes };
  } catch (error) {
    console.error(`Unreadable challenge ${postId}`, error);
    return null;
  }
};

/** Whether a player has already posted their one challenge for a date. */
export const postedChallengeOn = async (userId: string, date: string): Promise<boolean> =>
  (await redis.hGet(keys.created(date), userId)) === '1';

/**
 * Claims a player's one challenge for the day. Returns false if they already
 * posted one; the claim only lasts two days, as nothing else needs it.
 */
export const claimDailyChallenge = async (userId: string, date: string): Promise<boolean> => {
  const key = keys.created(date);
  const claimed = await redis.hSetNX(key, userId, '1');
  await redis.expire(key, 60 * 60 * 48);
  return claimed === 1;
};

/** Gives the day's claim back, when posting the challenge failed. */
export const releaseDailyChallenge = async (userId: string, date: string): Promise<void> => {
  await redis.hDel(keys.created(date), [userId]);
};

/**
 * Records a player's report on a challenge. Returns how many players have now
 * reported it, or null if this player already had: each player counts once.
 */
export const flagChallenge = async (postId: string, userId: string): Promise<number | null> => {
  const fresh = await redis.hSetNX(keys.flags(postId), userId, '1');
  await keep(keys.flags(postId));
  return fresh ? redis.hLen(keys.flags(postId)) : null;
};

/** Forgets everything stored about a challenge, when its post is deleted. */
export const forgetChallenge = async (postId: string): Promise<void> => {
  await redis.del(keys.challenge(postId), keys.flags(postId), ...scopeKeys(challengeScope(postId)));
  await redis.zRem(keys.challenges, [postId]);
};

/* ---------------------------------------------------------------- */
/* Testing aids                                                     */
/* ---------------------------------------------------------------- */

/** Testing aid: forgets a player's cuts and result for a date so they can play it again. */
export const resetResult = async (date: string, userId: string, username: string): Promise<boolean> => {
  const scope = dailyScope(date);
  const cleared = await Promise.all(shapeIndexes.map((i) => redis.hDel(keys.shapeCuts(scope, i), [userId])));
  const result = await getResult(scope, userId);
  if (!result) return cleared.some((n) => n > 0);

  await redis.hDel(keys.results(scope), [userId]);
  await redis.zRem(keys.board(scope), [username]);
  await redis.incrBy(keys.sum(scope), -Math.round(result.total * 10));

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
  const scope = dailyScope(date);
  const rows = fakeLadder(count);
  for (let i = 0; i < rows.length; i += 500) await redis.zAdd(keys.board(scope), ...rows.slice(i, i + 500));
  await redis.incrBy(keys.sum(scope), rows.reduce((sum, row) => sum + row.score, 0));
  await keep(...scopeKeys(scope));
  return rows.length;
};

/** Testing aid: removes the made-up players again, leaving real results alone. */
export const clearLadder = async (date: string, count: number): Promise<number> => {
  const board = keys.board(dailyScope(date));
  const rows = fakeLadder(count);
  let removed = 0;
  let total = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500);
    const scores = await Promise.all(batch.map((row) => redis.zScore(board, row.member)));
    const present = batch.filter((_, j) => scores[j] !== undefined);
    if (present.length === 0) continue;
    removed += await redis.zRem(board, present.map((row) => row.member));
    total += present.reduce((sum, row) => sum + row.score, 0);
  }
  if (total) await redis.incrBy(keys.sum(dailyScope(date)), -total);
  return removed;
};
