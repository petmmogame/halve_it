import { Hono } from 'hono';
import type { MenuItemRequest, UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { ensureDailyPost, today } from '../core/post';
import { resetResult } from '../core/store';

export const menu = new Hono();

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

/** Moderator-only testing aid: clears your own result so you can replay a puzzle. */
menu.post('/reset-result', async (c) => {
  const body = await c.req.json<MenuItemRequest>().catch(() => null);
  const userId = context.userId;
  const username = await reddit.getCurrentUsername();
  if (!userId || !username) {
    return c.json<UiResponse>({ showToast: 'Log in to reset your result' }, 200);
  }
  try {
    // From a post's menu this resets that post's puzzle; otherwise today's.
    const date = (body?.targetId ? await redis.get(`post-date:${body.targetId}`) : undefined) ?? today();
    const cleared = await resetResult(date, userId, username);
    return c.json<UiResponse>(
      {
        showToast: cleared
          ? `Cleared your result and challenges for ${date}. Refresh the post to play again.`
          : `No saved result for ${date}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error resetting result: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not reset your result' }, 400);
  }
});
