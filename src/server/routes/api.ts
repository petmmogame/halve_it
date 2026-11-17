import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  type ApiError,
  CHALLENGE_LIMIT,
  type ChallengeResponse,
  type LookupResponse,
  type DayResult,
  GRADE_EMOJI,
  type InitResponse,
  type ResultsResponse,
  errorOf,
  formatPct,
  gradeOf,
  isUsername,
  prettyDate,
  puzzleNumber,
  totalError,
} from '../../shared/api';
import { cutLength, isCut, leftShare } from '../../shared/geometry';
import { SHAPES_PER_DAY, shapesForDate } from '../../shared/shapes';
import { postDate, today } from '../core/post';
import {
  alreadyChallenged,
  buildResults,
  challengesSent,
  getRival,
  recordChallenge,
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
  const [result, streak, players, rival] = await Promise.all([
    user ? getResult(date, user.id) : null,
    user ? getStreak(user.id, now) : 0,
    playerCount(date),
    user ? getRival(date, user.name) : null,
  ]);
  return c.json<InitResponse>({
    date,
    number: puzzleNumber(date),
    live: date === now,
    username: user?.name ?? null,
    result,
    streak,
    players,
    rival,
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

api.post('/share', async (c) => {
  const date = postDate();
  const user = await currentUser();
  const { postId } = context;
  const result = user ? await getResult(date, user.id) : null;
  if (!user || !result || !postId) return c.json(fail('Play this puzzle first.'), 400);
  if (result.shared) return c.json({ status: 'ok' });

  const squares = result.shares.map((s) => GRADE_EMOJI[gradeOf(errorOf(s))]).join('');
  const splits = result.shares
    .map((s) => `${formatPct(Math.max(s, 100 - s))}/${formatPct(Math.min(s, 100 - s))}`)
    .join(' · ');
  try {
    await reddit.submitComment({
      id: postId,
      text: `Halve It #${puzzleNumber(date)}: off by ${formatPct(result.total)}% in total\n\n${squares}\n\n${splits}`,
      runAs: 'USER',
    });
  } catch (error) {
    console.error('Failed to post result comment', error);
    return c.json(fail('Could not post your comment. Try again in a moment.'), 500);
  }
  await markShared(date, user.id, result);
  return c.json({ status: 'ok' });
});

/** Confirms a Reddit username exists, so the challenge panel can check as you type. */
api.get('/user-lookup', async (c) => {
  const name = c.req.query('name')?.replace(/^\/?u\//i, '');
  if (!isUsername(name)) return c.json(fail('Not a valid username'), 400);
  try {
    const user = await reddit.getUserByUsername(name);
    if (!user) return c.json(fail('No Reddit user by that name'), 404);
    return c.json<LookupResponse>({ name: user.username });
  } catch {
    return c.json(fail('No Reddit user by that name'), 404);
  }
});

/** Sends a Reddit private message challenging another user to this post's puzzle. */
api.post('/challenge', async (c) => {
  const date = postDate();
  const { postId, subredditName } = context;
  const user = await currentUser();
  const body = await c.req.json<{ to?: unknown }>().catch(() => ({ to: undefined }));
  const rawTo = typeof body.to === 'string' ? body.to.trim().replace(/^\/?u\//i, '') : undefined;

  if (!user || !postId) return c.json(fail('Log in to challenge a friend.'), 400);
  if (!isUsername(rawTo)) return c.json(fail('That is not a valid username.'), 400);
  if (rawTo.toLowerCase() === user.name.toLowerCase()) {
    return c.json(fail("You can't challenge yourself."), 400);
  }
  const result = await getResult(date, user.id);
  if (!result) return c.json(fail('Play this puzzle first.'), 400);

  const sent = await challengesSent(date, user.id);
  if (sent >= CHALLENGE_LIMIT) {
    return c.json(fail(`You've sent all ${CHALLENGE_LIMIT} challenges for this puzzle.`), 429);
  }
  const target = await reddit.getUserByUsername(rawTo).catch(() => undefined);
  if (!target) return c.json(fail('No Reddit user by that name.'), 404);
  if (await alreadyChallenged(date, user.id, target.username)) {
    return c.json(fail(`You already challenged u/${target.username} today.`), 409);
  }

  const number = puzzleNumber(date);
  const squares = result.shares.map((s) => GRADE_EMOJI[gradeOf(errorOf(s))]).join('');
  const link = `https://www.reddit.com/r/${subredditName}/comments/${postId.replace(/^t3_/, '')}/`;
  try {
    await reddit.sendPrivateMessage({
      to: target.username,
      // Reddit shows these as chat requests whose preview runs the subject into
      // the body, so the subject doesn't repeat the challenger's name.
      subject: `Halve It #${number} challenge`,
      text: [
        `u/${user.name} was off by **${formatPct(result.total)}%** in total. Can you cut closer to 50/50?`,
        squares,
        `[Play Halve It #${number} (${prettyDate(date)})](${link})`,
        `^(You got this because a player sent you a challenge from r/${subredditName}.)`,
      ].join('\n\n'),
    });
  } catch (error) {
    console.error('Failed to send challenge', error);
    return c.json(fail("Reddit wouldn't deliver that message. Try again later."), 502);
  }
  const used = await recordChallenge(date, user.id, user.name, target.username, result.total);
  return c.json<ChallengeResponse>({ to: target.username, remaining: CHALLENGE_LIMIT - used });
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
