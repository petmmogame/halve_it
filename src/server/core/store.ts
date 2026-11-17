import { redis } from '@devvit/web/server';
import {
  addDays,
  type DayResult,
  type LeaderRow,
  type ResultsResponse,
} from '../../shared/api';
import { type Cut, isCut } from '../../shared/geometry';
import { SHAPES_PER_DAY } from '../../shared/shapes';

/** At most this many players' cuts are kept per day for the overlay. */
const CROWD_LIMIT = 150;

const keys = {
  results: (date: string) => `day:${date}:results`,
  board: (date: string) => `day:${date}:board`,
  crowd: (date: string, shape: number) => `day:${date}:cuts:${shape}`,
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

  if ((await playerCount(date)) <= CROWD_LIMIT) {
    await Promise.all(
      result.cuts.map((cut, i) =>
        redis.hSet(keys.crowd(date, i), { [username]: cut.map((n) => n.toFixed(1)).join(',') })
      )
    );
  }
  if (live) await bumpStreak(userId, date);
};

const readCrowd = async (date: string, except: string | null): Promise<Cut[][]> =>
  Promise.all(
    Array.from({ length: SHAPES_PER_DAY }, async (_, i) => {
      const all = await redis.hGetAll(keys.crowd(date, i));
      const cuts: Cut[] = [];
      for (const [name, raw] of Object.entries(all)) {
        if (name === except) continue;
        const cut = raw.split(',').map(Number);
        if (isCut(cut)) cuts.push(cut);
      }
      return cuts;
    })
  );

export const buildResults = async (
  date: string,
  result: DayResult,
  user: { id: string; name: string } | null,
  currentDate: string
): Promise<ResultsResponse> => {
  const board = keys.board(date);
  const [players, sum, rank, topRows, crowd, streak] = await Promise.all([
    redis.zCard(board),
    redis.get(keys.sum(date)),
    user ? redis.zRank(board, user.name) : Promise.resolve(undefined),
    redis.zRange(board, 0, 9, { by: 'rank' }),
    readCrowd(date, user?.name ?? null),
    user ? getStreak(user.id, currentDate) : Promise.resolve(0),
  ]);
  const top: LeaderRow[] = topRows.map((row) => ({ name: row.member, total: row.score / 10 }));
  return {
    result,
    rank: rank === undefined ? null : rank + 1,
    players,
    average: players > 0 && sum ? Math.round(Number(sum) / players) / 10 : null,
    streak,
    top,
    crowd,
  };
};

/** Testing aid: forgets a player's result for a date so they can play it again. */
export const resetResult = async (date: string, userId: string, username: string): Promise<boolean> => {
  const result = await getResult(date, userId);
  if (!result) return false;

  await redis.hDel(keys.results(date), [userId]);
  await redis.zRem(keys.board(date), [username]);
  await redis.incrBy(keys.sum(date), -Math.round(result.total * 10));
  await Promise.all(
    Array.from({ length: SHAPES_PER_DAY }, (_, i) => redis.hDel(keys.crowd(date, i), [username]))
  );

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
