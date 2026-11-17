import { useId, useMemo } from 'react';
import {
  type Cut,
  type Shape,
  cutLength,
  extendCut,
  halvingCut,
  leftShare,
  shapePath,
} from '../../shared/geometry';

/** One loop of the demo, in seconds. */
const LOOP = 4.2;
/** Share of the shape left of the demo's cut, in percent. */
const MISS = 58;
/** How far the halves part, in board units. */
const GAP = 3;

const side = (cut: Cut, sign: 1 | -1): string => {
  const [x1, y1, x2, y2] = extendCut(cut);
  const len = cutLength(cut) || 1;
  const nx = (-(cut[3] - cut[1]) / len) * 400 * sign;
  const ny = ((cut[2] - cut[0]) / len) * 400 * sign;
  return `${x1},${y1} ${x2},${y2} ${x2 + nx},${y2 + ny} ${x1 + nx},${y1 + ny}`;
};

// Shared timeline: rest, blade sweeps, halves part, hold with the 50|50 tag, close.
const KEY_TIMES = '0;0.26;0.38;0.8;0.9;1';
const EASE = '0 0 1 1;0.2 0.9 0.3 1;0 0 1 1;0.5 0 0.5 1;0 0 1 1';

/**
 * Today's first shape being sliced into perfect halves, on a loop. Drawn with
 * SVG animation so it stays crisp vector throughout, and needs no script.
 */
export const DemoBoard = ({ shape, label }: { shape: Shape; label: string }) => {
  const id = useId().replace(/:/g, '');
  const reduced = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  // A near miss: about 58/42, so the demo shows the challenge rather than the answer.
  const cut = useMemo(() => halvingCut(shape, -0.42, MISS), [shape]);
  const bigger = Math.round(Math.max(leftShare(shape, cut), 100 - leftShare(shape, cut)));
  const path = shapePath(shape);

  const len = cutLength(cut) || 1;
  const nx = (-(cut[3] - cut[1]) / len) * GAP;
  const ny = ((cut[2] - cut[0]) / len) * GAP;
  // The visible blade runs across the middle of the board along the cut.
  const ux = (cut[2] - cut[0]) / len;
  const uy = (cut[3] - cut[1]) / len;
  const mx = (cut[0] + cut[2]) / 2;
  const my = (cut[1] + cut[3]) / 2;
  const blade: Cut = [mx - ux * 46, my - uy * 46, mx + ux * 46, my + uy * 46];

  const part = (sign: 1 | -1) =>
    reduced ? null : (
      <animateTransform
        attributeName="transform"
        type="translate"
        dur={`${LOOP}s`}
        repeatCount="indefinite"
        keyTimes={KEY_TIMES}
        calcMode="spline"
        keySplines={EASE}
        values={`0 0;0 0;${nx * sign} ${ny * sign};${nx * sign} ${ny * sign};0 0;0 0`}
      />
    );
  const still = (sign: 1 | -1) => (reduced ? `translate(${nx * sign} ${ny * sign})` : undefined);

  return (
    <div className="demo-wrap">
    <svg className="board demo" viewBox="0 0 100 100" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.08" />
        </linearGradient>
        <clipPath id={`${id}-a`}>
          <polygon points={side(cut, 1)} />
        </clipPath>
        <clipPath id={`${id}-b`}>
          <polygon points={side(cut, -1)} />
        </clipPath>
      </defs>

      {/* Drawn a little smaller than in play, leaving the corners free for the readout. */}
      <g transform="translate(50 50) scale(0.8) translate(-50 -50)">

      {/* Each half moves as a whole with its clip, so it parts cleanly from the cut. */}
      {([1, -1] as const).map((sign) => (
        <g key={`shadow${sign}`} transform={still(sign)}>
          {part(sign)}
          <path
            d={path}
            fillRule="evenodd"
            className="paper-shadow"
            transform="translate(0.9 1.4)"
            clipPath={`url(#${id}-${sign === 1 ? 'a' : 'b'})`}
          />
        </g>
      ))}

      {/* While whole, an uncut copy sits under the halves to hide the hairline
          seam where they meet; it disappears as they part. */}
      <path d={path} fillRule="evenodd" className="paper paper-a" opacity={reduced ? 0 : 1}>
        {!reduced && (
          <animate
            attributeName="opacity"
            dur={`${LOOP}s`}
            repeatCount="indefinite"
            keyTimes="0;0.28;0.3;0.9;0.92;1"
            values="1;1;0;0;1;1"
          />
        )}
      </path>

      {([1, -1] as const).map((sign) => (
        <g key={sign} transform={still(sign)}>
          {part(sign)}
          <g clipPath={`url(#${id}-${sign === 1 ? 'a' : 'b'})`}>
            <path d={path} fillRule="evenodd" className="paper paper-a" />
            {sign === -1 && (
              <path d={path} fillRule="evenodd" className="paper paper-b" opacity={reduced ? 1 : 0}>
                {!reduced && (
                  <animate
                    attributeName="opacity"
                    dur={`${LOOP}s`}
                    repeatCount="indefinite"
                    keyTimes={KEY_TIMES}
                    values="0;0;1;1;0;0"
                  />
                )}
              </path>
            )}
            <path d={path} fillRule="evenodd" fill={`url(#${id}-sheen)`} />
          </g>
        </g>
      ))}

      {!reduced && (
        <line
          x1={blade[0]}
          y1={blade[1]}
          x2={blade[2]}
          y2={blade[3]}
          className="blade-trail"
          pathLength={1}
          strokeDasharray="1 1"
        >
          <animate
            attributeName="stroke-dashoffset"
            dur={`${LOOP}s`}
            repeatCount="indefinite"
            keyTimes="0;0.2;0.3;1"
            values="1;1;0;0"
          />
          <animate
            attributeName="opacity"
            dur={`${LOOP}s`}
            repeatCount="indefinite"
            keyTimes="0;0.18;0.2;0.32;0.44;1"
            values="0;0;1;1;0;0"
          />
        </line>
      )}

      </g>
    </svg>
      {/* The demo deliberately misses, so the reveal reads as a dare. */}
      <p className={`demo-readout${reduced ? ' still' : ''}`} aria-hidden="true">
        <span className="readout-split">
          <b className="readout-a">{bigger}</b>
          <i>/</i>
          <b className="readout-b">{100 - bigger}</b>
        </span>
        <span className="readout-note">
          So close.
          <br />
          Can you do better?
        </span>
      </p>
    </div>
  );
};
