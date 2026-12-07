import { type Post, context, reddit, redis } from '@devvit/web/server';
import { isT3 } from '@devvit/web/shared';
import { type NextGame, FIRST_DATE, addDays, isDateString, prettyDate, puzzleNumber, utcDate } from '../../shared/api';
import { type Shape, roundedShape } from '../../shared/geometry';
import {
  RETENTION_SECONDS,
  type Scope,
  challengeScope,
  challengeToPlay,
  dailyScope,
  getSavedAvatar,
  saveAvatar,
  forgetChallenge,
  getPuzzle,
  saveChallenge,
} from './store';

export const today = (): string => {
  const date = utcDate(Date.now());
  return date < FIRST_DATE ? FIRST_DATE : date;
};

/** The puzzle date a post was created for. Falls back to today for posts without data. */
export const postDate = (): string => {
  const date = context.postData?.date;
  return isDateString(date) ? date : today();
};

/** The puzzle a post holds: the daily puzzle for a date, or a player's challenge. */
export type PostPuzzle =
  | { kind: 'daily'; date: string; scope: Scope }
  | { kind: 'challenge'; postId: string; scope: Scope };

export const postPuzzle = (): PostPuzzle => {
  const { postData, postId } = context;
  if (postData?.kind === 'challenge' && postId) {
    return { kind: 'challenge', postId, scope: challengeScope(postId) };
  }
  const date = postDate();
  return { kind: 'daily', date, scope: dailyScope(date) };
};

const postKeys = {
  forDate: (date: string) => `post:${date}`,
  date: (postId: string) => `post-date:${postId}`,
  thread: (postId: string) => `thread:${postId}`,
};

/** False when a post has been deleted or removed, so the day's puzzle gets posted again. */
const stillUp = async (id: string): Promise<boolean> => {
  if (!isT3(id)) return false;
  try {
    const post = await reddit.getPostById(id);
    return !post.removed && post.removedByCategory === undefined && post.authorName !== '[deleted]';
  } catch {
    return false;
  }
};

const THREAD_TEXT = [
  '**Share your Halve It results here!**',
  'After you play, tap **Post score as comment** and your score is added as a reply to this comment.',
].join('\n\n');

/**
 * The pinned comment that score comments reply to, as the Devvit Rules ask for
 * score sharing. Created with the post, or on first use for older posts.
 */
export const resultsThread = async (postId: string): Promise<string> => {
  const saved = await redis.get(postKeys.thread(postId));
  if (saved) return saved;
  if (!isT3(postId)) throw new Error(`Not a post id: ${postId}`);

  const comment = await reddit.submitComment({ id: postId, text: THREAD_TEXT, runAs: 'APP' });
  try {
    await comment.distinguish(true);
  } catch (error) {
    // Pinning needs the app's moderator rights; an unpinned thread still works.
    console.error('Could not pin the results thread', error);
  }
  await redis.set(postKeys.thread(postId), comment.id);
  await redis.expire(postKeys.thread(postId), RETENTION_SECONDS);
  return comment.id;
};

/** The post flair moderators made for each kind of post, matched by its text. */
const POST_FLAIRS: Record<PostPuzzle['kind'], string> = { daily: 'Official Game', challenge: 'User Creation' };

/**
 * Tags a new post with its kind's post flair. Set as the app, a moderator, so
 * it works on players' challenges too. A post without its flair still plays,
 * so a missing flair is logged rather than failing the post.
 */
const flairPost = async (postId: string, kind: PostPuzzle['kind']): Promise<void> => {
  const name = POST_FLAIRS[kind];
  const { subredditName } = context;
  try {
    if (!isT3(postId)) throw new Error(`Not a post id: ${postId}`);
    const templates = await reddit.getPostFlairTemplates(subredditName);
    const template = templates.find((t) => t.text.trim().toLowerCase() === name.toLowerCase());
    if (!template) throw new Error(`No "${name}" post flair in r/${subredditName}`);
    await reddit.setPostFlair({ subredditName, postId, flairTemplateId: template.id });
  } catch (error) {
    console.error(`Could not flair post ${postId} as "${name}"`, error);
  }
};

/**
 * Puts a new daily post in the community highlights and takes the earlier
 * daily posts out, so only today's game sits at the top. Highlights moderators
 * added by hand are left alone, and challenges are never highlighted. A daily
 * post that couldn't be highlighted still plays, so a failure is only logged.
 */
const highlightDaily = async (post: Post, date: string): Promise<void> => {
  try {
    const subreddit = await reddit.getCurrentSubreddit();
    const highlighted = (await subreddit.getHighlightedPosts()).map((h) => h.postId).filter((id) => id !== post.id);
    // Only daily posts have a remembered date.
    const dates = highlighted.length > 0 ? await redis.mGet(highlighted.map(postKeys.date)) : [];
    for (const [i, postId] of highlighted.entries()) {
      if (dates[i]) await (await reddit.getPostById(postId)).unhighlight();
    }
    // Ending when the next puzzle is posted (00:05 UTC) makes it a "Happening now" event.
    await post.highlight({ highlightLabelType: 'EVENT', highlightUntil: new Date(`${addDays(date, 1)}T00:05:00Z`) });
  } catch (error) {
    console.error(`Could not highlight the daily post ${post.id}`, error);
  }
};

/** How far back the result card looks for a game to catch up on: daily posts are remembered for 30 days. */
const CATCH_UP_DAYS = 30;

const postUrl = (postId: string): string =>
  `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

/**
 * The newest official game, from today back, that the player hasn't finished.
 * `finished` says which of the given dates they have. Deleted posts are
 * forgotten by onPostDelete, so every remembered post can be opened.
 */
const catchUpGame = async (
  now: string,
  finished: (dates: string[]) => Promise<boolean[]>
): Promise<NextGame | null> => {
  const dates = Array.from({ length: CATCH_UP_DAYS }, (_, back) => addDays(now, -back)).filter(
    (date) => date >= FIRST_DATE
  );
  const [postIds, done] = await Promise.all([redis.mGet(dates.map(postKeys.forDate)), finished(dates)]);
  for (const [i, date] of dates.entries()) {
    const postId = postIds[i];
    if (postId && !done[i]) return { kind: 'daily', number: puzzleNumber(date), url: postUrl(postId) };
  }
  return null;
};

/**
 * What the result card offers next: the newest official game the player
 * hasn't finished, else the newest player challenge they haven't, else nothing.
 */
export const nextGame = async (
  now: string,
  finished: (dates: string[]) => Promise<boolean[]>,
  user: { id: string; name: string } | null
): Promise<NextGame | null> => {
  const daily = await catchUpGame(now, finished);
  if (daily) return daily;
  const challenge = await challengeToPlay(user, context.postId);
  return challenge ? { kind: 'challenge', url: postUrl(challenge) } : null;
};

/** Creates the post for a date, or returns the existing one. */
export const ensureDailyPost = async (date: string): Promise<{ id: string; created: boolean }> => {
  const existing = await redis.get(postKeys.forDate(date));
  if (existing && (await stillUp(existing))) return { id: existing, created: false };

  const post = await reddit.submitCustomPost({
    title: `Halve It #${puzzleNumber(date)} · ${prettyDate(date)}`,
    postData: { date },
    textFallback: {
      text: `Halve It #${puzzleNumber(date)}: five shapes, one straight cut each. Get as close to a 50/50 split as you can. Open this post on new Reddit or the app to play.`,
    },
  });
  await redis.set(postKeys.forDate(date), post.id);
  await redis.set(postKeys.date(post.id), date);
  await Promise.all(
    [postKeys.forDate(date), postKeys.date(post.id)].map((key) => redis.expire(key, RETENTION_SECONDS))
  );
  await flairPost(post.id, 'daily');
  await highlightDaily(post, date);
  await resultsThread(post.id).catch((error: unknown) => {
    console.error('Could not start the results thread', error);
  });
  return { id: post.id, created: true };
};

/**
 * Stores the day's first shape on the post itself, so the post can draw its
 * start screen without waiting for the server. Only a preview: the game and
 * scoring always use the saved puzzle.
 */
export const attachPreview = async (postId: string, date: string): Promise<void> => {
  if (!isT3(postId)) throw new Error(`Not a post id: ${postId}`);
  const [first] = await getPuzzle(date);
  if (!first) throw new Error(`No shapes saved for ${date}`);
  const post = await reddit.getPostById(postId);
  await post.mergePostData({ date, firstShape: JSON.stringify(roundedShape(first)) });
};

/**
 * A player's Reddit avatar, or null when they have none or it can't be looked
 * up. Saved for a day, so showing a challenge doesn't ask Reddit every time.
 */
export const avatarOf = async (username: string): Promise<string | null> => {
  const saved = await getSavedAvatar(username);
  if (saved !== undefined) return saved;
  try {
    const user = await reddit.getUserByUsername(username);
    const url = (await user?.getSnoovatarUrl()) ?? null;
    // Only Reddit's own avatars come back; anyone else shows their initial.
    if (!url) console.log(`u/${username} has no Reddit avatar to show`);
    await saveAvatar(username, url);
    return url;
  } catch (error) {
    // The card shows their initial instead, and the next view tries again.
    console.error(`Could not look up the avatar of ${username}`, error);
    return null;
  }
};

/**
 * Posts a player's challenge from their account, only ever after they tap
 * "Post Game". The game's title is the player's own words, so it goes to
 * Reddit's safety checks with the post.
 */
export const postChallenge = async (
  creator: string,
  gameTitle: string,
  shapes: Shape[],
  date: string
): Promise<string> => {
  const [first] = shapes;
  if (!first) throw new Error(`A challenge by ${creator} has no shapes`);
  const title = `${gameTitle} · Halve It challenge by u/${creator}`;
  const avatar = await avatarOf(creator);
  const post = await reddit.submitCustomPost({
    title,
    runAs: 'USER',
    // Lets Reddit's safety tools see what was posted on the player's behalf.
    userGeneratedContent: { text: title },
    // The avatar rides on the post too, so the feed card shows it before the server answers.
    postData: {
      date,
      kind: 'challenge',
      creator,
      title: gameTitle,
      ...(avatar ? { avatar } : {}),
      firstShape: JSON.stringify(roundedShape(first)),
    },
    textFallback: {
      text: `${creator} drew five shapes for Halve It. Cut each one exactly in half. Open this post on new Reddit or the app to play.`,
    },
  });
  await saveChallenge(post.id, { creator, title: gameTitle, createdDate: date, shapes });
  await flairPost(post.id, 'challenge');
  return post.url;
};

/** Forgets everything stored about a deleted post. */
export const forgetPost = async (postId: string): Promise<void> => {
  await forgetChallenge(postId);
  const date = await redis.get(postKeys.date(postId));
  if (date && (await redis.get(postKeys.forDate(date))) === postId) {
    await redis.del(postKeys.forDate(date));
  }
  await redis.del(postKeys.date(postId), postKeys.thread(postId));
};


/** Drops a post's results thread so the next score comment starts a new one. */
export const forgetThread = async (postId: string): Promise<void> => {
  await redis.del(postKeys.thread(postId));
};
