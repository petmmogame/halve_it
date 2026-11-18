import { redis } from '@devvit/web/server';
import {
  addDays,
  type DayResult,
  type LeaderRow,
  type ResultsResponse,
} from '../../shared/api';

const keys = {
  results: (date: string) => `day:${date}:results`,
  board: (date: string) => `day:${date}:board`,
  sum: (date: string) => `day:${date}:sum`,
  user: (userId: string) => `user:${userId}`,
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

const putResult = (date: string, userId: string, result: DayResult): Promise<number> =>
  redis.hSet(keys.results(date), { [userId]: JSON.stringify(result) });

export const markShared = async (date: string, userId: string, result: DayResult): Promise<void> => {
  await putResult(date, userId, { ...result, shared: true });
};

export const playerCount = (date: string): Promise<number> => redis.zCard(keys.board(date));

/** Current streak as of `currentDate`; a streak survives until a full day is missed. */
export const getStreak = async (userId: string, currentDate: string): Promise<number> => {
  const [last, streak] = await redis.hMGet(keys.user(userId), ['last', 'streak']);
  if (!last || !streak) return 0;
  return last >= addDays(currentDate, -1) ? Number(streak) || 0 : 0;
};

const bumpStreak = async (userId: string, date: string): Promise<number> => {
  const [last, streak] = await redis.hMGet(keys.user(userId), ['last', 'streak']);
  if (last === date) return Number(streak) || 1;
  // Catching up on an older post must not rewind the streak.
  if (last && last > date) return 0;
  const next = last === addDays(date, -1) ? (Number(streak) || 0) + 1 : 1;
  await redis.hSet(keys.user(userId), { last: date, streak: String(next) });
  await redis.hIncrBy(keys.user(userId), 'games', 1);
  return next;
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

  await redis.zAdd(keys.board(date), {
    member: username,
    score: Math.round(result.total * 10),
  });
  await redis.incrBy(keys.sum(date), Math.round(result.total * 10));

  if (live) await bumpStreak(userId, date);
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

export const setPref = async (userId: string, pref: 'joined', on: boolean): Promise<void> => {
  if (on) await redis.hSet(keys.user(userId), { [pref]: '1' });
  else await redis.hDel(keys.user(userId), [pref]);
};

/** Testing aid: forgets a player's result for a date so they can play it again. */
export const resetResult = async (date: string, userId: string, username: string): Promise<boolean> => {
  const challenges = await resetChallenges(date, userId, username);
  const result = await getResult(date, userId);
  if (!result) return challenges > 0;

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
    await redis.hIncrBy(keys.user(userId), 'games', -1);
  }
  return true;
};

const challengeKeys = {
  /** Challenges received, per recipient: challenger name -> their total x10. */
  inbox: (date: string, to: string) => `day:${date}:challenged:${to.toLowerCase()}`,
  /** How many challenges a player has sent for a puzzle. */
  sent: (date: string, userId: string) => `day:${date}:sent:${userId}`,
  /** Who a player has challenged for a puzzle: lowercased name -> 1. */
  sentTo: (date: string, userId: string) => `day:${date}:sent-to:${userId}`,
};

export const challengesSent = async (date: string, userId: string): Promise<number> =>
  Number(await redis.get(challengeKeys.sent(date, userId))) || 0;

export const alreadyChallenged = async (date: string, userId: string, to: string): Promise<boolean> =>
  (await redis.hGet(challengeKeys.sentTo(date, userId), to.toLowerCase())) !== undefined;

export const recordChallenge = async (
  date: string,
  userId: string,
  from: string,
  to: string,
  total: number
): Promise<number> => {
  await redis.hSet(challengeKeys.inbox(date, to), { [from]: String(Math.round(total * 10)) });
  await redis.expire(challengeKeys.inbox(date, to), 60 * 60 * 24 * 30);
  await redis.hSet(challengeKeys.sentTo(date, userId), { [to.toLowerCase()]: '1' });
  await redis.expire(challengeKeys.sentTo(date, userId), 60 * 60 * 24 * 30);
  const sent = await redis.incrBy(challengeKeys.sent(date, userId), 1);
  await redis.expire(challengeKeys.sent(date, userId), 60 * 60 * 24 * 30);
  return sent;
};

/** The strongest challenger a player has for a puzzle, if any. */
export const getRival = async (
  date: string,
  username: string
): Promise<{ by: string; total: number } | null> => {
  const all = await redis.hGetAll(challengeKeys.inbox(date, username));
  let best: { by: string; total: number } | null = null;
  for (const [by, raw] of Object.entries(all)) {
    const total = Number(raw) / 10;
    if (Number.isFinite(total) && (!best || total < best.total)) best = { by, total };
  }
  return best;
};

/** Testing aid: forgets the challenges a player sent for a puzzle. Returns how many. */
const resetChallenges = async (date: string, userId: string, username: string): Promise<number> => {
  const recipients = await redis.hKeys(challengeKeys.sentTo(date, userId));
  await Promise.all(recipients.map((to) => redis.hDel(challengeKeys.inbox(date, to), [username])));
  await redis.del(challengeKeys.sentTo(date, userId), challengeKeys.sent(date, userId));
  return recipients.length;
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
