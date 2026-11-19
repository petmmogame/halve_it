import { useId } from 'react';
import { type Cut, type Shape, cutLength, extendCut, shapePath } from '../../shared/geometry';

const side = (cut: Cut, sign: 1 | -1): string => {
  const [x1, y1, x2, y2] = extendCut(cut);
  const len = cutLength(cut) || 1;
  const nx = (-(cut[3] - cut[1]) / len) * 400 * sign;
  const ny = ((cut[2] - cut[0]) / len) * 400 * sign;
  return `${x1},${y1} ${x2},${y2} ${x2 + nx},${y2 + ny} ${x1 + nx},${y1 + ny}`;
};

type MiniProps = {
  shape: Shape;
  /** When given, the shape is drawn as two coloured halves split by this cut. */
  cut?: Cut | undefined;
  className?: string;
};

/** A small static drawing of a shape: a silhouette, or its two cut halves. */
export const Mini = ({ shape, cut, className }: MiniProps) => {
  const id = useId().replace(/:/g, '');
  const path = shapePath(shape);
  return (
    <svg className={`mini ${className ?? ''}`} viewBox="12 12 76 76" aria-hidden="true">
      {cut ? (
        <>
          <clipPath id={`${id}-a`}>
            <polygon points={side(cut, 1)} />
          </clipPath>
          <clipPath id={`${id}-b`}>
            <polygon points={side(cut, -1)} />
          </clipPath>
          <path d={path} fillRule="evenodd" className="paper-a" clipPath={`url(#${id}-a)`} />
          <path d={path} fillRule="evenodd" className="paper-b" clipPath={`url(#${id}-b)`} />
        </>
      ) : (
        <path d={path} fillRule="evenodd" className="mini-fill" />
      )}
    </svg>
  );
};
