import { type PointerEvent, useEffect, useId, useRef, useState } from 'react';
import {
  type Cut,
  type Pt,
  type Shape,
  cutLength,
  cutShare,
  extendCut,
  shapePath,
} from '../../shared/geometry';
import { sound, startStretch } from '../lib/sound';

type BoardProps = {
  shape: Shape;
  /** A finished cut to display. */
  cut?: Cut | undefined;
  /** Pull the two halves apart along the cut. */
  split?: boolean;
  /** Enables dragging; called with a cut that passes through the shape. */
  onCut?: (cut: Cut) => void;
  /** Called when a drag ends without dividing the shape. */
  onMiss?: () => void;
  /** Shows the animated "drag across" demonstration. */
  hint?: boolean;
  label: string;
  /** Play the slice animation when the split first appears. Defaults to true. */
  animateSplit?: boolean;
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

/** Timeline of a cut, in ms: the blade sweeps the line, then the halves part. */
const SWEEP_MS = 170;
const PART_AT = 120;
const PART_MS = 460;
const SWEEP_FADE_MS = 260;

// Ease out with a slight overshoot, so the halves pop apart and settle.
const springOut = (t: number): number => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

const Halves = ({ shape, cut, ids, animate }: { shape: Shape; cut: Cut; ids: string; animate: boolean }) => {
  // Everything is redrawn as vectors each frame. A CSS transform here makes
  // browsers stretch a cached bitmap, which looks blurry until it ends.
  const [elapsed, setElapsed] = useState(animate ? 0 : Infinity);
  useEffect(() => {
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setElapsed(Infinity);
      return;
    }
    const began = performance.now();
    const end = PART_AT + PART_MS;
    let frame = requestAnimationFrame(function tick(now) {
      const t = now - began;
      setElapsed(t);
      if (t < end) frame = requestAnimationFrame(tick);
      else setElapsed(Infinity);
    });
    return () => cancelAnimationFrame(frame);
  }, [animate]);

  const len = cutLength(cut) || 1;
  const ux = (cut[2] - cut[0]) / len;
  const uy = (cut[3] - cut[1]) / len;
  const nx = -uy;
  const ny = ux;
  const gap = GAP * springOut(Math.min(1, Math.max(0, (elapsed - PART_AT) / PART_MS)));
  const path = shapePath(shape);

  // The blade travels along the player's drag, a little past both ends.
  const sweep = Math.min(1, elapsed / SWEEP_MS);
  const glow = Math.max(0, 1 - (elapsed - SWEEP_MS) / SWEEP_FADE_MS);
  const from: [number, number] = [cut[0] - ux * 30, cut[1] - uy * 30];
  const reach = (len + 60) * sweep;
  return (
    <>
      <clipPath id={`${ids}-a`}>
        <polygon points={halfPlane(cut, 1)} />
      </clipPath>
      <clipPath id={`${ids}-b`}>
        <polygon points={halfPlane(cut, -1)} />
      </clipPath>
      <g transform={`translate(${nx * gap + 0.9} ${ny * gap + 1.4})`} clipPath={`url(#${ids}-a)`}>
        <path d={path} fillRule="evenodd" className="paper-shadow" />
      </g>
      <g transform={`translate(${-nx * gap + 0.9} ${-ny * gap + 1.4})`} clipPath={`url(#${ids}-b)`}>
        <path d={path} fillRule="evenodd" className="paper-shadow" />
      </g>
      <g transform={`translate(${nx * gap} ${ny * gap})`}>
        <g clipPath={`url(#${ids}-a)`}>
          <path d={path} fillRule="evenodd" className="paper paper-a" />
          <path d={path} fillRule="evenodd" fill={`url(#${ids}-sheen)`} />
        </g>
      </g>
      <g transform={`translate(${-nx * gap} ${-ny * gap})`}>
        <g clipPath={`url(#${ids}-b)`}>
          <path d={path} fillRule="evenodd" className="paper paper-b" />
          <path d={path} fillRule="evenodd" fill={`url(#${ids}-sheen)`} />
        </g>
      </g>
      {glow > 0 && Number.isFinite(elapsed) && (
        <g opacity={glow} aria-hidden="true">
          <line
            x1={from[0]}
            y1={from[1]}
            x2={from[0] + ux * reach}
            y2={from[1] + uy * reach}
            className="blade-trail"
          />
          <circle cx={from[0] + ux * reach} cy={from[1] + uy * reach} r="1.6" className="blade-tip" />
        </g>
      )}
    </>
  );
};

const Line = ({ cut, className }: { cut: Cut; className: string }) => (
  <line x1={cut[0]} y1={cut[1]} x2={cut[2]} y2={cut[3]} className={className} />
);

export const Board = ({
  shape,
  cut,
  split,
  onCut,
  onMiss,
  hint,
  label,
  animateSplit,
}: BoardProps) => {
  const ids = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ from: Pt; to: Pt } | null>(null);
  const stretch = useRef<ReturnType<typeof startStretch> | null>(null);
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
    sound.press();
    stretch.current = startStretch();
  };

  const release = () => {
    stretch.current?.stop();
    stretch.current = null;
  };

  // A board taken away mid-drag must not leave the hum playing.
  useEffect(() => () => stretch.current?.stop(), []);

  const move = (e: PointerEvent) => {
    if (!drag) return;
    const at = locate(e);
    if (!at) return;
    setDrag({ from: drag.from, to: at });
    stretch.current?.update(Math.hypot(at[0] - drag.from[0], at[1] - drag.from[1]));
  };

  const finish = () => {
    if (!drag || !onCut) return;
    setDrag(null);
    release();
    const made: Cut = [drag.from[0], drag.from[1], drag.to[0], drag.to[1]];
    if (cutLength(made) < MIN_DRAG) return;
    if (cutShare(shape, made) === null) onMiss?.();
    else {
      // A short tick on phones that support it; ignored everywhere else.
      navigator.vibrate?.(12);
      sound.snip();
      onCut(made);
    }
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
      onPointerCancel={() => {
        setDrag(null);
        release();
      }}
    >
      <defs>
        <linearGradient id={`${ids}-sheen`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.08" />
        </linearGradient>
        <clipPath id={`${ids}-shape`}>
          <path d={path} clipRule="evenodd" />
        </clipPath>
      </defs>
      {cut && split ? (
        <Halves key={cut.join()} shape={shape} cut={cut} ids={ids} animate={animateSplit ?? true} />
      ) : (
        <>
          <path d={path} fillRule="evenodd" className="paper-shadow" transform="translate(0.9 1.4)" />
          <path d={path} fillRule="evenodd" className="paper paper-a" />
          <path d={path} fillRule="evenodd" fill={`url(#${ids}-sheen)`} />
        </>
      )}

      {cut && !split && (
        <>
          <Line cut={extendCut(cut)} className="cut-mine-faint" />
          <g clipPath={`url(#${ids}-shape)`}>
            <Line cut={extendCut(cut)} className="cut-mine" />
          </g>
        </>
      )}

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
