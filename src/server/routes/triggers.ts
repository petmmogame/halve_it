import { Hono } from 'hono';
import type { Context } from 'hono';
import { ensureDailyPost, today } from '../core/post';

/** Runs on install and from the daily schedule; both just make sure today's post exists. */
const postToday = async (c: Context) => {
  try {
    const post = await ensureDailyPost(today());
    console.log(`Daily post check (${c.req.path}): ${post.created ? 'created' : 'already exists'} ${post.id}`);
    return c.json({ status: 'success', message: `${post.created ? 'Created' : 'Kept'} post ${post.id}` }, 200);
  } catch (error) {
    console.error(`Error creating daily post: ${error}`);
    return c.json({ status: 'error', message: 'Failed to create daily post' }, 400);
  }
};

export const triggers = new Hono();
triggers.post('/on-app-install', postToday);

export const cron = new Hono();
cron.post('/daily-post', postToday);
