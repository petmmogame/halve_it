import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { isT1, isT3 } from '@devvit/web/shared';
import {
  type ApiError,
  type BadgesResponse,
  type ChallengeInfo,
  type ChallengeResponse,
  type CutResponse,
  type DayResult,
  type InitResponse,
  type ReportResponse,
  type ResultsResponse,
  MAX_TITLE_LENGTH,
  SHAPES_PER_DAY,
  cleanTitle,
  isBadge,
  puzzleNumber,
  puzzleTitle,
  scoreComment,
  totalError,
} from '../../shared/api';
import {
  type DrawingProblem,
  MAX_LOOPS,
  MAX_LOOP_POINTS,
  SHAPES_PER_CHALLENGE,
  drawingFromLoops,
} from '../../shared/drawing';
import { type Pt, type Shape, cutShare, isCut } from '../../shared/geometry';
import { shapeLabel } from '../../shared/outlines';
import { getBadges, getBadgesForCard, refreshWornBadge, wearBadge } from '../core/flair';
import { avatarOf, forgetThread, nextGame, postChallenge, postPuzzle, resultsThread, today } from '../core/post';
import {
  type Scope,
  buildResults,
  claimDailyChallenge,
  flagChallenge,
  getChallenge,
  getProgress,
  getPuzzle,
  getResult,
  finishedDays,
  getStreak,
  leaderOf,
  markBadgesSeen,
  markCreated,
  markJoined,
  markShared,
  postedChallengeOn,
  playerCount,
  releaseDailyChallenge,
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

/**
 * Which days' official games count as done when looking for one to catch up on.
 * Logged-out results aren't saved, so for them it's every day from the puzzle
 * they just played on, and the card offers the day before.
 */
const finishedFor =
  (puzzle: Puzzle, user: { id: string } | null) =>
  async (dates: string[]): Promise<boolean[]> =>
    user ? finishedDays(user.id, dates) : dates.map((date) => !puzzle.challenge && date >= puzzle.date);

/**
 * The result card, with the player's flairs, whether a new one is waiting, the
 * game to play next, and whether they can still post a game today.
 */
const resultsCard = async (
  puzzle: Puzzle,
  result: DayResult,
  user: { id: string; name: string } | null,
  now: string
): Promise<ResultsResponse> => {
  const [card, badges, next, posted] = await Promise.all([
    buildResults(puzzle.scope, result, user, now),
    user ? getBadgesForCard(user, now) : { flairs: null, newFlair: false },
    nextGame(now, finishedFor(puzzle, user), user),
    user ? postedChallengeOn(user.id, now) : false,
  ]);
  return { ...card, ...badges, next, canCreate: !posted };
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

/** Everything a route needs about the puzzle this post holds. */
type Puzzle = {
  scope: Scope;
  shapes: Shape[];
  date: string;
  number: number;
  /** Today's daily puzzle: playing it counts towards the streak. */
  live: boolean;
  challenge: Pick<ChallengeInfo, 'creator' | 'title'> | null;
};

const ENDED = 'This challenge has ended. Challenges last 30 days.';

/** The post's puzzle, or null for a challenge that has ended. */
const loadPuzzle = async (now: string): Promise<Puzzle | null> => {
  const at = postPuzzle();
  if (at.kind === 'daily') {
    const shapes = await getPuzzle(at.date);
    return {
      scope: at.scope,
      shapes,
      date: at.date,
      number: puzzleNumber(at.date),
      live: at.date === now,
      challenge: null,
    };
  }
  const challenge = await getChallenge(at.postId);
  if (!challenge) return null;
  return {
    scope: at.scope,
    shapes: challenge.shapes,
    date: challenge.createdDate,
    number: puzzleNumber(challenge.createdDate),
    live: false,
    challenge: { creator: challenge.creator, title: challenge.title },
  };
};

/**
 * What a challenge's card shows: its creator, and once someone has finished it,
 * the player looking at it against whoever holds the best score.
 */
const challengeCard = async (
  challenge: Pick<ChallengeInfo, 'creator' | 'title'>,
  scope: Scope,
  user: { name: string } | null
): Promise<ChallengeInfo> => {
  const [avatar, top, viewerAvatar] = await Promise.all([
    avatarOf(challenge.creator),
    leaderOf(scope),
    user ? avatarOf(user.name) : null,
  ]);
  return {
    ...challenge,
    avatar,
    leader: top && { ...top, avatar: await avatarOf(top.name) },
    viewer: user && { name: user.name, avatar: viewerAvatar },
  };
};

api.get('/init', async (c) => {
  const now = today();
  const puzzle = await loadPuzzle(now);
  if (!puzzle) return c.json(fail(ENDED), 410);
  const { scope, shapes } = puzzle;
  const user = await currentUser();
  const [result, progress, streak, players, challenge] = await Promise.all([
    user ? getResult(scope, user.id) : null,
    user ? getProgress(scope, user.id) : [],
    user ? getStreak(user.id, now) : 0,
    playerCount(scope),
    puzzle.challenge ? challengeCard(puzzle.challenge, scope, user) : null,
  ]);
  return c.json<InitResponse>({
    date: puzzle.date,
    number: puzzle.number,
    shapes,
    labels: shapes.map(shapeLabel),
    live: puzzle.live,
    username: user?.name ?? null,
    result,
    progress: result ? [] : progress,
    streak,
    players,
    results: user && result ? await resultsCard(puzzle, result, user, now) : null,
    challenge,
  });
});

/**
 * Saves one cut the moment it is made. Each shape takes one cut per player, in
 * order, so leaving and coming back resumes the round rather than restarting it.
 */
api.post('/cut', async (c) => {
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to save your cuts.'), 401);
  const puzzle = await loadPuzzle(today());
  if (!puzzle) return c.json(fail(ENDED), 410);
  const body = await c.req
    .json<{ index?: unknown; cut?: unknown }>()
    .catch(() => ({ index: undefined, cut: undefined }));
  const { index, cut } = body;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= SHAPES_PER_DAY) {
    return c.json(fail('That shape does not exist.'), 400);
  }
  if (await getResult(puzzle.scope, user.id)) return c.json(fail('You have already played this puzzle.'), 409);

  const progress = await getProgress(puzzle.scope, user.id);
  // Already cut: the first cut stands, whatever this one was.
  const standing = progress[index];
  if (standing) return c.json<CutResponse>({ cut: standing });
  if (index !== progress.length) return c.json(fail(`Cut shape ${progress.length + 1} first.`), 409);

  const shape = puzzle.shapes[index];
  if (!shape || !isCut(cut) || cutShare(shape, cut) === null) {
    return c.json(fail('That cut misses the shape.'), 400);
  }
  return c.json<CutResponse>({ cut: await saveCut(puzzle.scope, user.id, index, cut) });
});

api.post('/submit', async (c) => {
  const now = today();
  const puzzle = await loadPuzzle(now);
  if (!puzzle) return c.json(fail(ENDED), 410);
  const { scope, shapes } = puzzle;
  const user = await currentUser();
  if (!user) {
    const body = await c.req.json<{ cuts?: unknown }>().catch(() => ({ cuts: undefined }));
    const scored = score(shapes, body.cuts);
    if (!scored) return c.json(fail('Those cuts could not be read.'), 400);
    return c.json<ResultsResponse>(await resultsCard(puzzle, scored, null, now));
  }

  // Already played: the stored result stands.
  const played = await getResult(scope, user.id);
  if (played) return c.json<ResultsResponse>(await resultsCard(puzzle, played, user, now));

  // Score the cuts saved as they were made, not whatever this request sends.
  const scored = score(shapes, await getProgress(scope, user.id));
  if (!scored) return c.json(fail('Cut all five shapes first.'), 409);
  await saveResult(scope, user.id, user.name, scored, puzzle.live ? puzzle.date : null);
  const subredditName = context.subredditName;
  if (puzzle.live && subredditName) {
    // A worn streak badge shows the new day count; failing that never costs the player their result.
    await refreshWornBadge(subredditName, user, now).catch((error: unknown) => {
      console.error(`Could not refresh the worn badge of ${user.name}`, error);
    });
  }
  // Another tab may have finished first; the stored result wins.
  const saved = (await getResult(scope, user.id)) ?? scored;
  return c.json<ResultsResponse>(await resultsCard(puzzle, saved, user, now));
});

/**
 * Posts the player's score as their own comment, replying to the post's pinned
 * results thread. Only ever triggered by the player tapping the button in the game.
 */
api.post('/share', async (c) => {
  const puzzle = await loadPuzzle(today());
  if (!puzzle) return c.json(fail(ENDED), 410);
  const user = await currentUser();
  const { postId } = context;
  const result = user ? await getResult(puzzle.scope, user.id) : null;
  if (!user || !result || !postId) return c.json(fail('Play this puzzle first.'), 400);
  if (result.shared) return c.json({ status: 'ok' });

  const text = scoreComment(puzzleTitle(puzzle), result);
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
  await markShared(puzzle.scope, user.id, result);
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

/* ---------------------------------------------------------------- */
/* Badges                                                            */
/* ---------------------------------------------------------------- */

/** The player's flairs. Opening them counts as seeing every one earned so far. */
api.get('/badges', async (c) => {
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to see your flairs.'), 401);
  const badges = await getBadges(user, today());
  await markBadgesSeen(user.id, badges.earned.map((b) => b.badge));
  return c.json<BadgesResponse>(badges);
});

/** Sets the player's flair to a badge they've earned. Only ever triggered by the player tapping it. */
api.post('/flair', async (c) => {
  const user = await currentUser();
  const subredditName = context.subredditName;
  if (!user || !subredditName) return c.json(fail('Log in to wear a flair.'), 401);
  const body = await c.req.json<{ badge?: unknown }>().catch(() => ({ badge: undefined }));
  if (!isBadge(body.badge)) return c.json(fail('That flair does not exist.'), 400);
  try {
    const badges = await wearBadge(subredditName, user, body.badge, today());
    if (!badges) return c.json(fail("You haven't earned that flair yet."), 403);
    return c.json<BadgesResponse>(badges);
  } catch (error) {
    console.error(`Could not set the ${body.badge} badge flair for ${user.name}`, error);
    return c.json(fail('Could not change your flair. Try again in a moment.'), 502);
  }
});

/* ---------------------------------------------------------------- */
/* Player-made challenges                                            */
/* ---------------------------------------------------------------- */

const PROBLEM_TEXT: Record<DrawingProblem, string> = {
  'too-small': 'is too small',
  'too-thin': 'is too thin in places to cut fairly',
  'piece-too-small': 'has a piece too small to cut fairly',
  'too-narrow': 'is too long and narrow',
  'too-close': 'has pieces that overlap',
  'bad-hole': 'has a hole that can’t be cut fairly',
};

/** A drawn loop from the request: a few hundred points at most, all on or near the board. */
const readLoop = (value: unknown): Pt[] | null => {
  if (!Array.isArray(value) || value.length < 3 || value.length > MAX_LOOP_POINTS) return null;
  const pts: Pt[] = [];
  for (const p of value) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [x, y]: unknown[] = p;
    if (typeof x !== 'number' || typeof y !== 'number' || !(x >= -10 && x <= 110 && y >= -10 && y <= 110)) {
      return null;
    }
    pts.push([x, y]);
  }
  return pts;
};

/** One shape's loops from the request, or null if any is unreadable. */
const readLoops = (value: unknown): Pt[][] | null => {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_LOOPS) return null;
  const loops = value.map(readLoop);
  return loops.every((loop): loop is Pt[] => loop !== null) ? loops : null;
};

/**
 * Posts a player's five drawn shapes as a challenge for others to play. Each
 * shape is checked again here; each player may post one challenge a day.
 */
api.post('/challenge', async (c) => {
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to post a challenge.'), 401);
  const body = await c.req.json<{ shapes?: unknown; title?: unknown }>().catch(() => ({ shapes: undefined, title: undefined }));
  const title = cleanTitle(body.title);
  if (!title) return c.json(fail(`Give your game a title of up to ${MAX_TITLE_LENGTH} characters.`), 400);
  const drawn = body.shapes;
  if (!Array.isArray(drawn) || drawn.length !== SHAPES_PER_CHALLENGE) {
    return c.json(fail(`Draw all ${SHAPES_PER_CHALLENGE} shapes first.`), 400);
  }
  const shapes: Shape[] = [];
  for (const [i, value] of drawn.entries()) {
    const loops = readLoops(value);
    if (!loops) return c.json(fail(`Shape ${i + 1} couldn’t be read. Redraw it.`), 400);
    const drawing = drawingFromLoops(loops);
    if (!drawing.shape) return c.json(fail(`Shape ${i + 1} ${PROBLEM_TEXT[drawing.problem ?? 'too-small']}. Redraw it.`), 400);
    shapes.push(drawing.shape);
  }

  const date = today();
  if (!(await claimDailyChallenge(user.id, date))) {
    return c.json(fail("You've already posted a challenge today. Come back tomorrow!"), 429);
  }
  try {
    const url = await postChallenge(user.name, title, shapes, date);
    await markCreated(user.id);
    return c.json<ChallengeResponse>({ url });
  } catch (error) {
    console.error(`Failed to post a challenge for ${user.name}`, error);
    await releaseDailyChallenge(user.id, date);
    return c.json(fail('Could not post your challenge. Try again in a moment.'), 502);
  }
});

/**
 * Reports from different players before a challenge goes to the moderators.
 * A few keep one player from filling the mod queue; moderators decide what is removed.
 */
const REPORTS_FOR_MODS = 4;

/** Reports a challenge as inappropriate; from the fourth player on, each report reaches the mod queue. */
api.post('/report', async (c) => {
  const at = postPuzzle();
  if (at.kind !== 'challenge') return c.json(fail('Only player challenges can be reported here.'), 400);
  const user = await currentUser();
  if (!user) return c.json(fail('Log in to report a challenge.'), 401);
  const reports = await flagChallenge(at.postId, user.id);
  if (reports === null || reports < REPORTS_FOR_MODS || !isT3(at.postId)) {
    return c.json<ReportResponse>({ sentToMods: false });
  }
  try {
    const challenge = await reddit.getPostById(at.postId);
    await reddit.report(challenge, { reason: `Reported as inappropriate by ${reports} Halve It players` });
    return c.json<ReportResponse>({ sentToMods: true });
  } catch (error) {
    // The report still counts; the next player's report tries the mod queue again.
    console.error(`Could not send reported challenge ${at.postId} to the mod queue`, error);
    return c.json<ReportResponse>({ sentToMods: false });
  }
});
