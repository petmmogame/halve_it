import { context } from '@devvit/web/client';
import type { InitResponse } from '../../shared/api';

/**
 * Remembers the last thing this post showed on this device, so a reload (Reddit
 * re-creates the post when it scrolls back into view) can draw it instantly
 * instead of flashing the start screen. Fresh data replaces it moments later.
 * Storage can be unavailable in some browsers; every access is guarded.
 */
// Bump the version whenever InitResponse changes shape, so older saved views are ignored.
const key = (): string => `halve-it:view:v3:${context.postId}:${context.userId ?? 'guest'}`;

export const readView = (): InitResponse | null => {
  try {
    const raw = localStorage.getItem(key());
    if (!raw) return null;
    const parsed: InitResponse = JSON.parse(raw);
    return parsed;
  } catch {
    return null;
  }
};

export const saveView = (view: InitResponse): void => {
  try {
    localStorage.setItem(key(), JSON.stringify(view));
  } catch {
    // Not being able to cache only costs the instant redraw.
  }
};
