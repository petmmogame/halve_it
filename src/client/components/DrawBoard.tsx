import { type PointerEvent, useId, useRef, useState } from 'react';
import { type Pt, type Ring, shapePath } from '../../shared/geometry';
import { pointOnBoard } from '../lib/board';
import { sound, startStretch } from '../lib/sound';

type DrawBoardProps = {
  /** The outline drawn so far for this shape, where it was drawn, shown as paper on the mat. */
  outline: Ring[];
  /** Outline pieces too small or too thin to keep, shown in red. */
  badPieces: number[];
  /** Called with each loop as drawn, once the finger lifts. */
  onDrawn: (loop: Pt[]) => void;
  label: string;
};

/** Points closer than this to the last one (board units) add nothing but noise. */
const MIN_STEP = 0.8;

const polyline = (pts: readonly Pt[]): string => pts.map((p) => `${p[0]},${p[1]}`).join(' ');

/** The cutting mat as a drawing surface: each loop dragged adds to the shape. */
export const DrawBoard = ({ outline, badPieces, onDrawn, label }: DrawBoardProps) => {
  const ids = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const [trail, setTrail] = useState<Pt[] | null>(null);
  // Drawing creaks like the cut does, a little more with every stretch of line.
  const creak = useRef<((length: number) => void) | null>(null);
  const drawnLength = useRef(0);

  const start = (e: PointerEvent<SVGSVGElement>) => {
    const at = pointOnBoard(svg.current, e);
    if (!at) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setTrail([at]);
    drawnLength.current = 0;
    sound.press();
    creak.current = startStretch();
  };

  const move = (e: PointerEvent) => {
    const last = trail?.[trail.length - 1];
    const at = pointOnBoard(svg.current, e);
    if (!trail || !last || !at) return;
    const step = Math.hypot(at[0] - last[0], at[1] - last[1]);
    if (step < MIN_STEP) return;
    setTrail([...trail, at]);
    drawnLength.current += step;
    creak.current?.(drawnLength.current);
  };

  const finish = () => {
    creak.current = null;
    if (!trail) return;
    setTrail(null);
    if (trail.length > 2) onDrawn(trail);
  };

  const first = trail?.[0];
  const last = trail?.[trail.length - 1];
  const paper = outline.length > 0 ? shapePath({ kind: 'drawn', rings: outline }) : null;
  return (
    <svg
      ref={svg}
      className="board board-live"
      viewBox="0 0 100 100"
      role="img"
      aria-label={label}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={() => {
        creak.current = null;
        setTrail(null);
      }}
    >
      <defs>
        <linearGradient id={`${ids}-sheen`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      {paper && (
        <>
          <path d={paper} className="paper-shadow" transform="translate(0.9 1.4)" />
          <path d={paper} className="paper paper-a" />
          <path d={paper} fill={`url(#${ids}-sheen)`} />
          {badPieces.map((i) => {
            const ring = outline[i];
            return ring && <path key={i} d={shapePath({ kind: 'drawn', rings: [ring] })} className="paper-bad" />;
          })}
        </>
      )}
      {trail && first && last && (
        <>
          <polygon points={polyline(trail)} className="draw-fill" />
          <polyline points={polyline(trail)} className="draw-trail" />
          {/* Where the loop will close when the finger lifts. */}
          <line x1={last[0]} y1={last[1]} x2={first[0]} y2={first[1]} className="draw-close" />
          <circle cx={first[0]} cy={first[1]} r="1.4" className="cut-end" />
        </>
      )}
    </svg>
  );
};
