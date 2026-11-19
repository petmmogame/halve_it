import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { isT1 } from '@devvit/web/shared';
import {
  type ApiError,
  type DayResult,
  type InitResponse,
  type ResultsResponse,
  puzzleNumber,
  scoreComment,
  totalError,
} from '../../shared/api';
import { cutLength, isCut, leftShare } from '../../shared/geometry';
import { SHAPES_PER_DAY, shapesForDate } from '../../shared/shapes';
import { forgetThread, postDate, resultsThread, today } from '../core/post';
import {
  buildResults,
  getResult,
  getStreak,
  markShared,
  playerCount,
  saveResult,
  setPref,
} from '../core/store';

export const api = new Hono();

const fail = (message: string): ApiError => ({ status: 'error', message });

const currentUser = async (): Promise<{ id: string; name: string } | null> => {
  const id = context.userId;
  if (!id) return null;
  const name = await reddit.getCurrentUsername();
  return name ? { id, name } : null;
};

/** Scores cuts on the server so the leaderboard can't be fed made-up numbers. */
const score = (date: string, cuts: unknown): DayResult | null => {
  if (!Array.isArray(cuts) || cuts.length !== SHAPES_PER_DAY) return null;
  const shapes = shapesForDate(date);
  const clean = [];
  const shares = [];
  for (let i = 0; i < SHAPES_PER_DAY; i++) {
    const cut: unknown = cuts[i];
    const shape = shapes[i];
    if (!shape || !isCut(cut) || cutLength(cut) < 1) return null;
    clean.push(cut);
    shares.push(Math.round(leftShare(shape, cut) * 10) / 10);
  }
  return { cuts: clean, shares, total: totalError(shares), shared: false };
};

api.get('/init', async (c) => {
  const date = postDate();
  const now = today();
  const user = await currentUser();
  const [result, streak, players] = await Promise.all([
    user ? getResult(date, user.id) : null,
    user ? getStreak(user.id, now) : 0,
    playerCount(date),
  ]);
  return c.json<InitResponse>({
    date,
    number: puzzleNumber(date),
    live: date === now,
    username: user?.name ?? null,
    result,
    streak,
    players,
    results: user && result ? await buildResults(date, result, user, now) : null,
  });
});

api.post('/submit', async (c) => {
  const date = postDate();
  const now = today();
  const body = await c.req.json<{ cuts?: unknown }>().catch(() => ({ cuts: undefined }));
  const scored = score(date, body.cuts);
  if (!scored) return c.json(fail('Those cuts could not be read.'), 400);

  const user = await currentUser();
  if (!user) {
    return c.json<ResultsResponse>(await buildResults(date, scored, null, now));
  }
  await saveResult(date, user.id, user.name, scored, date === now);
  // If they had already played, the stored result wins.
  const saved = (await getResult(date, user.id)) ?? scored;
  return c.json<ResultsResponse>(await buildResults(date, saved, user, now));
});

api.get('/results', async (c) => {
  const date = postDate();
  const user = await currentUser();
  const result = user ? await getResult(date, user.id) : null;
  if (!user || !result) return c.json(fail('Play this puzzle first.'), 404);
  return c.json<ResultsResponse>(await buildResults(date, result, user, today()));
});

/**
 * Posts the player's score as their own comment, replying to the post's pinned
 * results thread. Only ever triggered by the player confirming in the game.
 */
api.post('/share', async (c) => {
  const date = postDate();
  const user = await currentUser();
  const { postId } = context;
  const result = user ? await getResult(date, user.id) : null;
  if (!user || !result || !postId) return c.json(fail('Play this puzzle first.'), 400);
  if (result.shared) return c.json({ status: 'ok' });

  const text = scoreComment(puzzleNumber(date), result);
  const reply = async (): Promise<void> => {
    const thread = await resultsThread(postId);
    if (!isT1(thread)) throw new Error(`Not a comment id: ${thread}`);
    await reddit.submitComment({ id: thread, text, runAs: 'USER' });
  };
  try {
    await reply().catch(async (error: unknown) => {
      // The pinned thread may have been deleted; start a fresh one and try once more.
      console.error('Reply to results thread failed, starting a new thread', error);
      await forgetThread(postId);
      await reply();
    });
  } catch (error) {
    console.error('Failed to post result comment', error);
    return c.json(fail('Could not post your comment. Try again in a moment.'), 500);
  }
  await markShared(date, user.id, result);
  return c.json({ status: 'ok' });
});

/** Subscribes the player to the subreddit the game lives in. */
api.post('/join', async (c) => {
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to join.'), 400);
  try {
    await reddit.subscribeToCurrentSubreddit();
  } catch (error) {
    console.error('Failed to subscribe', error);
    return c.json(fail("Couldn't join right now. Try again later."), 502);
  }
  await setPref(user.id, 'joined', true);
  return c.json({ joined: true });
});
