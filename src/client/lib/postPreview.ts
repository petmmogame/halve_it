import { context } from '@devvit/web/client';
import { isDateString } from '../../shared/api';
import { type Shape, isShape } from '../../shared/geometry';

export type PostPreview = {
  date: string;
  shape: Shape;
  creator: string | null;
  title: string | null;
  avatar: string | null;
};

/**
 * The date and first shape stored on the post when it was made, so the post can
 * draw its start screen before the server answers. Older posts don't have it.
 */
export const readPostPreview = (): PostPreview | null => {
  const date = context.postData?.date;
  const stored = context.postData?.firstShape;
  const creator = context.postData?.kind === 'challenge' ? context.postData.creator : null;
  const avatar = context.postData?.avatar;
  const title = context.postData?.title;
  if (!isDateString(date) || typeof stored !== 'string') return null;
  try {
    const shape: unknown = JSON.parse(stored);
    if (!isShape(shape)) return null;
    return {
      date,
      shape,
      creator: typeof creator === 'string' ? creator : null,
      title: typeof title === 'string' ? title : null,
      avatar: typeof avatar === 'string' ? avatar : null,
    };
  } catch (error) {
    console.error('Unreadable shape in post data', error);
    return null;
  }
};
