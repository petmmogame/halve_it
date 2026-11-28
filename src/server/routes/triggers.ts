import { Hono } from 'hono';
import type { Context } from 'hono';
import type { OnPostDeleteRequest } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { addDays } from '../../shared/api';
import { creditPodium } from '../core/flair';
import { attachPreview, ensureDailyPost, forgetPost, today } from '../core/post';
import { applyRetention, getPuzzle } from '../core/store';

/**
 * Makes sure today's shapes are saved and today's post exists. Runs on install,
 * on upgrade and from the daily schedule.
 */
const postToday = async (c: Context) => {
  try {
    const date = today();
    await getPuzzle(date);
    const post = await ensureDailyPost(date);
    // Also reaches a post made before previews existed. Without it the post
    // still works, it just waits for the server before drawing.
    await attachPreview(post.id, date).catch((error: unknown) => {
      console.error(`Could not store the preview on post ${post.id}`, error);
    });
    console.log(`Daily post check (${c.req.path}): ${post.created ? 'created' : 'already exists'} ${post.id}`);
    return c.json({ status: 'success', message: `${post.created ? 'Created' : 'Kept'} post ${post.id}` }, 200);
  } catch (error) {
    console.error(`Error saving the daily puzzle or creating its post: ${error}`);
    return c.json({ status: 'error', message: 'Failed to create daily post' }, 400);
  }
};

export const triggers = new Hono();
triggers.post('/on-app-install', postToday);
triggers.post('/on-app-upgrade', postToday);

/** A deleted post takes everything stored about it with it. */
triggers.post('/on-post-delete', async (c) => {
  const event = await c.req.json<OnPostDeleteRequest>().catch(() => null);
  if (event?.postId) await forgetPost(event.postId);
  return c.json({ status: 'success' }, 200);
});

export const cron = new Hono();
cron.post('/daily-post', async (c) => {
  // Keep every stored player record on its 30-day clock, credit yesterday's podium, then post the day's puzzle.
  await applyRetention(today()).catch((error: unknown) => {
    console.error('Retention sweep failed', error);
  });
  // Yesterday is over: credit its final top three with their badges.
  const subredditName = context.subredditName;
  const yesterday = addDays(today(), -1);
  if (subredditName) {
    await creditPodium(subredditName, yesterday, today()).catch((error: unknown) => {
      console.error(`Could not credit the podium for ${yesterday}`, error);
    });
  }
  return postToday(c);
});
