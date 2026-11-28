import { Hono } from 'hono';
import type { Context } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { setUpBadgeFlairs } from '../core/flair';
import { ensureDailyPost, today } from '../core/post';
import { clearLadder, resetResult, seedLadder } from '../core/store';

export const menu = new Hono();

/** The only community where the moderator testing tools work. */
const TEST_SUBREDDIT = 'halve_it_dev';

const outsideTestSubreddit = (): boolean => context.subredditName?.toLowerCase() !== TEST_SUBREDDIT;

const testingOnly = (c: Context) =>
  c.json<UiResponse>({ showToast: `Testing tools only work in r/${TEST_SUBREDDIT}` }, 200);

/** The puzzle date a menu click refers to: the post's own date, or today from the subreddit menu. */
const menuDate = async (c: Context): Promise<string> => {
  const body = await c.req.json<MenuItemRequest>().catch(() => null);
  return (body?.targetId ? await redis.get(`post-date:${body.targetId}`) : undefined) ?? today();
};

menu.post('/post-create', async (c) => {
  try {
    const post = await ensureDailyPost(today());
    return c.json<UiResponse>(
      { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}` },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: "Could not post today's puzzle" }, 400);
  }
});

/** Creates the badge flairs, or updates them; the custom emoji must already be uploaded. */
menu.post('/flair-setup', async (c) => {
  const subredditName = context.subredditName;
  if (!subredditName) return c.json<UiResponse>({ showToast: 'Open this from the subreddit menu' }, 200);
  try {
    const { created, updated } = await setUpBadgeFlairs(subredditName);
    return c.json<UiResponse>({ showToast: `Badge flairs ready: ${created} created, ${updated} updated` }, 200);
  } catch (error) {
    console.error(`Error setting up badge flairs in r/${subredditName}: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not set up badge flairs' }, 400);
  }
});

/** Moderator-only testing aid: clears your own result so you can replay a puzzle. */
menu.post('/reset-result', async (c) => {
  if (outsideTestSubreddit()) return testingOnly(c);
  const userId = context.userId;
  const username = await reddit.getCurrentUsername();
  if (!userId || !username) {
    return c.json<UiResponse>({ showToast: 'Log in to reset your result' }, 200);
  }
  try {
    // From a post's menu this resets that post's puzzle; otherwise today's.
    const date = await menuDate(c);
    const cleared = await resetResult(date, userId, username);
    return c.json<UiResponse>(
      {
        showToast: cleared
          ? `Cleared your cuts for ${date}. Refresh the post to play again.`
          : `Nothing saved for ${date}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error resetting result: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not reset your result' }, 400);
  }
});

const FAKE_PLAYERS = 10_000;


/** Moderator-only testing aid: fills a day's leaderboard with made-up players. */
menu.post('/seed-ladder', async (c) => {
  if (outsideTestSubreddit()) return testingOnly(c);
  try {
    const date = await menuDate(c);
    const added = await seedLadder(date, FAKE_PLAYERS);
    return c.json<UiResponse>({ showToast: `Added ${added.toLocaleString()} test players to ${date}` }, 200);
  } catch (error) {
    console.error(`Error seeding ladder: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not add test players' }, 400);
  }
});

/** Moderator-only testing aid: removes the made-up players again. */
menu.post('/clear-ladder', async (c) => {
  if (outsideTestSubreddit()) return testingOnly(c);
  try {
    const date = await menuDate(c);
    const removed = await clearLadder(date, FAKE_PLAYERS);
    return c.json<UiResponse>({ showToast: `Removed ${removed.toLocaleString()} test players from ${date}` }, 200);
  } catch (error) {
    console.error(`Error clearing ladder: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not remove test players' }, 400);
  }
});
