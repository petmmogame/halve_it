import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { isT1 } from '@devvit/web/shared';
import {
  type ApiError,
  type CutResponse,
  type DayResult,
  type InitResponse,
  type ResultsResponse,
  SHAPES_PER_DAY,
  puzzleNumber,
  scoreComment,
  totalError,
} from '../../shared/api';
import { type Shape, cutShare, isCut } from '../../shared/geometry';
import { SILHOUETTE_LABELS } from '../../shared/silhouettes';
import { forgetThread, postDate, resultsThread, today } from '../core/post';
import {
  buildResults,
  getProgress,
  getPuzzle,
  getResult,
  getStreak,
  markJoined,
  markShared,
  playerCount,
  saveCut,
  saveResult,
} from '../core/store';

export const api = new Hono();

const fail = (message: string): ApiError => ({ status: 'error', message });

const currentUser = async (): Promise<{ id: string; name: string } | null> => {
  const id = context.userId;
  if (!id) return null;
  // The request usually carries the name; asking Reddit costs a round trip.
  const name = context.username ?? (await reddit.getCurrentUsername());
  return name ? { id, name } : null;
};

/** Scores cuts on the server so the leaderboard can't be fed made-up numbers. */
const score = (shapes: Shape[], cuts: unknown): DayResult | null => {
  if (!Array.isArray(cuts) || cuts.length !== SHAPES_PER_DAY) return null;
  const clean = [];
  const shares = [];
  for (let i = 0; i < SHAPES_PER_DAY; i++) {
    const cut: unknown = cuts[i];
    const shape = shapes[i];
    const share = shape ? cutShare(shape, cut) : null;
    if (share === null || !isCut(cut)) return null;
    clean.push(cut);
    shares.push(share);
  }
  return { cuts: clean, shares, total: totalError(shares), shared: false };
};

api.get('/init', async (c) => {
  const date = postDate();
  const now = today();
  const user = await currentUser();
  const [shapes, result, progress, streak, players] = await Promise.all([
    getPuzzle(date),
    user ? getResult(date, user.id) : null,
    user ? getProgress(date, user.id) : [],
    user ? getStreak(user.id, now) : 0,
    playerCount(date),
  ]);
  return c.json<InitResponse>({
    date,
    number: puzzleNumber(date),
    shapes,
    labels: shapes.map((shape) => (shape.name ? (SILHOUETTE_LABELS[shape.name] ?? shape.name) : null)),
    live: date === now,
    username: user?.name ?? null,
    result,
    progress: result ? [] : progress,
    streak,
    players,
    results: user && result ? await buildResults(date, result, user, now) : null,
  });
});

/**
 * Saves one cut the moment it is made. Each shape takes one cut per player, in
 * order, so leaving and coming back resumes the round rather than restarting it.
 */
api.post('/cut', async (c) => {
  const date = postDate();
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to save your cuts.'), 401);
  const body = await c.req
    .json<{ index?: unknown; cut?: unknown }>()
    .catch(() => ({ index: undefined, cut: undefined }));
  const { index, cut } = body;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= SHAPES_PER_DAY) {
    return c.json(fail('That shape does not exist.'), 400);
  }
  if (await getResult(date, user.id)) return c.json(fail('You have already played this puzzle.'), 409);

  const progress = await getProgress(date, user.id);
  // Already cut: the first cut stands, whatever this one was.
  const standing = progress[index];
  if (standing) return c.json<CutResponse>({ cut: standing });
  if (index !== progress.length) return c.json(fail(`Cut shape ${progress.length + 1} first.`), 409);

  const shape = (await getPuzzle(date))[index];
  if (!shape || !isCut(cut) || cutShare(shape, cut) === null) {
    return c.json(fail('That cut misses the shape.'), 400);
  }
  return c.json<CutResponse>({ cut: await saveCut(date, user.id, index, cut) });
});

api.post('/submit', async (c) => {
  const date = postDate();
  const now = today();
  const user = await currentUser();
  if (!user) {
    const body = await c.req.json<{ cuts?: unknown }>().catch(() => ({ cuts: undefined }));
    const scored = score(await getPuzzle(date), body.cuts);
    if (!scored) return c.json(fail('Those cuts could not be read.'), 400);
    return c.json<ResultsResponse>(await buildResults(date, scored, null, now));
  }

  // Already played: the stored result stands.
  const played = await getResult(date, user.id);
  if (played) return c.json<ResultsResponse>(await buildResults(date, played, user, now));

  // Score the cuts saved as they were made, not whatever this request sends.
  const [shapes, progress] = await Promise.all([getPuzzle(date), getProgress(date, user.id)]);
  const scored = score(shapes, progress);
  if (!scored) return c.json(fail('Cut all five shapes first.'), 409);
  await saveResult(date, user.id, user.name, scored, date === now);
  // Another tab may have finished first; the stored result wins.
  const saved = (await getResult(date, user.id)) ?? scored;
  return c.json<ResultsResponse>(await buildResults(date, saved, user, now));
});

/**
 * Posts the player's score as their own comment, replying to the post's pinned
 * results thread. Only ever triggered by the player tapping the button in the game.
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
  await markJoined(user.id);
  return c.json({ joined: true });
});
