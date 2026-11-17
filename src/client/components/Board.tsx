import { type PointerEvent, useEffect, useId, useRef, useState } from 'react';
import {
  type Cut,
  type Pt,
  type Shape,
  cutLength,
  extendCut,
  leftShare,
  shapePath,
} from '../../shared/geometry';

type BoardProps = {
  shape: Shape;
  /** A finished cut to display. */
  cut?: Cut | undefined;
  /** Pull the two halves apart along the cut. */
  split?: boolean;
  /** Other players' cuts, scored into the paper. */
  crowd?: Cut[];
  /** Enables dragging; called with a cut that passes through the shape. */
  onCut?: (cut: Cut) => void;
  /** Called when a drag ends without dividing the shape. */
  onMiss?: () => void;
  /** Shows the animated "drag across" demonstration. */
  hint?: boolean;
  label: string;
};

const MIN_DRAG = 5;

/** How far each half moves away from the cut, in board units. */
const GAP = 2.2;

const halfPlane = (cut: Cut, sign: 1 | -1): string => {
  const [x1, y1, x2, y2] = extendCut(cut);
  const len = cutLength(cut) || 1;
  const nx = (-(cut[3] - cut[1]) / len) * 400 * sign;
  const ny = ((cut[2] - cut[0]) / len) * 400 * sign;
  return `${x1},${y1} ${x2},${y2} ${x2 + nx},${y2 + ny} ${x1 + nx},${y1 + ny}`;
};

const Halves = ({ shape, cut, ids }: { shape: Shape; cut: Cut; ids: string }) => {
  // The gap is animated by redrawing the vector shape each frame. A CSS
  // transform here makes browsers stretch a cached bitmap, which looks blurry
  // until the animation ends.
  const [gap, setGap] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setGap(GAP);
      return;
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - began) / 450);
      // Ease out with a slight overshoot, so the halves pop apart and settle.
      const eased = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
      setGap(GAP * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const len = cutLength(cut) || 1;
  const nx = -(cut[3] - cut[1]) / len;
  const ny = (cut[2] - cut[0]) / len;
  const path = shapePath(shape);
  return (
    <>
      <clipPath id={`${ids}-a`}>
        <polygon points={halfPlane(cut, 1)} />
      </clipPath>
      <clipPath id={`${ids}-b`}>
        <polygon points={halfPlane(cut, -1)} />
      </clipPath>
      <g transform={`translate(${nx * gap} ${ny * gap})`}>
        <g clipPath={`url(#${ids}-a)`}>
          <path d={path} fillRule="evenodd" className="paper paper-a" />
        </g>
      </g>
      <g transform={`translate(${-nx * gap} ${-ny * gap})`}>
        <g clipPath={`url(#${ids}-b)`}>
          <path d={path} fillRule="evenodd" className="paper paper-b" />
        </g>
      </g>
    </>
  );
};

const Line = ({ cut, className }: { cut: Cut; className: string }) => (
  <line x1={cut[0]} y1={cut[1]} x2={cut[2]} y2={cut[3]} className={className} />
);

export const Board = ({ shape, cut, split, crowd, onCut, onMiss, hint, label }: BoardProps) => {
  const ids = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ from: Pt; to: Pt } | null>(null);
  const path = shapePath(shape);

  const locate = (e: PointerEvent): Pt | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    return [p.x, p.y];
  };

  const start = (e: PointerEvent<SVGSVGElement>) => {
    if (!onCut) return;
    const at = locate(e);
    if (!at) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: at, to: at });
  };

  const move = (e: PointerEvent) => {
    if (!drag) return;
    const at = locate(e);
    if (at) setDrag({ from: drag.from, to: at });
  };

  const finish = () => {
    if (!drag || !onCut) return;
    setDrag(null);
    const made: Cut = [drag.from[0], drag.from[1], drag.to[0], drag.to[1]];
    if (cutLength(made) < MIN_DRAG) return;
    const share = leftShare(shape, made);
    if (share < 0.5 || share > 99.5) onMiss?.();
    else onCut(made);
  };

  const live: Cut | null = drag ? [drag.from[0], drag.from[1], drag.to[0], drag.to[1]] : null;
  const aiming = live !== null && cutLength(live) >= 1;

  return (
    <svg
      ref={svg}
      className={`board${onCut ? ' board-live' : ''}`}
      viewBox="0 0 100 100"
      role="img"
      aria-label={label}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={() => setDrag(null)}
    >
      <defs>
        <pattern id={`${ids}-grid`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M10 0H0V10" className="grid-line" />
          <path d="M5 0V1M0 5H1" className="grid-tick" />
        </pattern>
        <clipPath id={`${ids}-shape`}>
          <path d={path} clipRule="evenodd" />
        </clipPath>
      </defs>
      <rect x="-300" y="-300" width="700" height="700" fill={`url(#${ids}-grid)`} />

      {cut && split ? (
        <Halves key={cut.join()} shape={shape} cut={cut} ids={ids} />
      ) : (
        <>
          <path d={path} fillRule="evenodd" className="paper-shadow" transform="translate(0.9 1.4)" />
          <path d={path} fillRule="evenodd" className="paper paper-a" />
        </>
      )}

      {crowd && crowd.length > 0 && (
        <g clipPath={`url(#${ids}-shape)`}>
          {crowd.map((c, i) => (
            <Line key={i} cut={extendCut(c)} className="cut-crowd" />
          ))}
        </g>
      )}

      {cut && !split && <Line cut={extendCut(cut)} className="cut-mine" />}

      {hint && !drag && !cut && (
        <g className="hint" aria-hidden="true">
          <line x1="14" y1="74" x2="86" y2="26" className="hint-line" />
          <circle r="3.2" className="hint-dot" />
        </g>
      )}

      {live && aiming && (
        <>
          <Line cut={extendCut(live)} className="cut-aim" />
          <Line cut={live} className="cut-blade" />
          <circle cx={live[0]} cy={live[1]} r="1.4" className="cut-end" />
          <circle cx={live[2]} cy={live[3]} r="1.4" className="cut-end" />
        </>
      )}
    </svg>
  );
};
