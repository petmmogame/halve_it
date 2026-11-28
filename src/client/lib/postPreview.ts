import { context } from '@devvit/web/client';
import { isDateString } from '../../shared/api';
import { type Shape, isShape } from '../../shared/geometry';

export type PostPreview = { date: string; shape: Shape; creator: string | null };

/**
 * The date and first shape stored on the post when it was made, so the post can
 * draw its start screen before the server answers. Older posts don't have it.
 */
export const readPostPreview = (): PostPreview | null => {
  const date = context.postData?.date;
  const stored = context.postData?.firstShape;
  const creator = context.postData?.kind === 'challenge' ? context.postData.creator : null;
  if (!isDateString(date) || typeof stored !== 'string') return null;
  try {
    const shape: unknown = JSON.parse(stored);
    return isShape(shape) ? { date, shape, creator: typeof creator === 'string' ? creator : null } : null;
  } catch (error) {
    console.error('Unreadable shape in post data', error);
    return null;
  }
};
