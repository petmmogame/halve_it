import { context, reddit, redis } from '@devvit/web/server';
import { isT3 } from '@devvit/web/shared';
import { FIRST_DATE, isDateString, prettyDate, puzzleNumber, utcDate } from '../../shared/api';

export const today = (): string => {
  const date = utcDate(Date.now());
  return date < FIRST_DATE ? FIRST_DATE : date;
};

/** The puzzle date a post was created for. Falls back to today for posts without data. */
export const postDate = (): string => {
  const date = context.postData?.date;
  return isDateString(date) ? date : today();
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

/** Creates the post for a date, or returns the existing one. */
export const ensureDailyPost = async (date: string): Promise<{ id: string; created: boolean }> => {
  const key = `post:${date}`;
  const existing = await redis.get(key);
  if (existing && (await stillUp(existing))) return { id: existing, created: false };

  const post = await reddit.submitCustomPost({
    title: `Halve It #${puzzleNumber(date)} · ${prettyDate(date)}`,
    postData: { date },
    textFallback: {
      text: `Halve It #${puzzleNumber(date)}: five shapes, one straight cut each. Get as close to a 50/50 split as you can. Open this post on new Reddit or the app to play.`,
    },
  });
  await redis.set(key, post.id);
  await redis.set(`post-date:${post.id}`, date);
  return { id: post.id, created: true };
};
