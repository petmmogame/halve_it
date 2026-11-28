import { describe, expect, it } from 'vitest';
import { MAX_LOOPS, addLoop, drawingFromLoops, tidyLoop } from './drawing';
import { type Pt, shapeArea } from './geometry';

/** A loop as a finger would trace it: many close points round an ellipse. */
const loop = (cx: number, cy: number, rx: number, ry: number, steps = 120, turns = 1): Pt[] =>
  Array.from({ length: Math.round(steps * turns) }, (_, i): Pt => {
    const t = (i / steps) * Math.PI * 2;
    return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
  });

const accepted = (loops: Pt[][]) => {
  const drawing = drawingFromLoops(loops);
  if (!drawing.shape) throw new Error(`rejected: ${drawing.problem}`);
  return drawing.shape;
};

describe('shapes drawn by players', () => {
  it('turns one loop into a centred puzzle shape', () => {
    const shape = accepted([loop(40, 55, 25, 18)]);
    expect(shape.rings).toHaveLength(1);
    for (const ring of shape.rings) {
      expect(ring.pts.length).toBeLessThanOrEqual(64);
      for (const [x, y] of ring.pts) expect(x >= 15 && x <= 85 && y >= 15 && y <= 85).toBe(true);
    }
  });

  it('closes a loop that overshoots its start, keeping only the outer outline', () => {
    // Round once and a quarter: the end crosses back over the start.
    const shape = accepted([loop(50, 50, 28, 22, 120, 1.25)]);
    expect(shape.rings).toHaveLength(1);
  });

  it('fills the middle of a loop drawn round twice', () => {
    const once = accepted([loop(50, 50, 28, 22)]);
    const twice = accepted([loop(50, 50, 28, 22, 120, 2)]);
    expect(shapeArea(twice)).toBeCloseTo(shapeArea(once), -1);
  });

  it('merges overlapping loops into one outline', () => {
    const shape = accepted([loop(40, 50, 20, 18), loop(60, 50, 20, 18)]);
    expect(shape.rings).toHaveLength(1);
  });

  it('keeps loops drawn well apart as separate pieces', () => {
    const shape = accepted([loop(28, 50, 16, 20), loop(72, 50, 16, 20)]);
    expect(shape.rings).toHaveLength(2);
  });

  it('lets pieces sit as close together as the player draws them', () => {
    // Two loops with only a hairline between them.
    const shape = accepted([loop(34, 50, 15, 18), loop(65.5, 50, 15, 18)]);
    expect(shape.rings).toHaveLength(2);
  });

  it('accepts four pieces as long as each holds 6% of the area', () => {
    const shape = accepted([loop(30, 30, 13, 11), loop(70, 30, 12, 12), loop(30, 70, 15, 14), loop(72, 68, 9, 7)]);
    expect(shape.rings).toHaveLength(4);
  });

  it('names a piece too small to cut fairly', () => {
    expect(drawingFromLoops([loop(40, 50, 25, 22), loop(85, 85, 3, 3)]).problem).toBe('piece-too-small');
  });

  it('points out which pieces are too small, even when an added piece pushed them under', () => {
    // On their own, the big piece and the small one pass; a third big piece leaves the small one under 6%.
    const big = loop(30, 35, 25, 25);
    const small = loop(80, 15, 8.5, 8.5);
    expect(drawingFromLoops([big, small]).problem).toBeNull();
    const drawing = drawingFromLoops([big, small, loop(68, 72, 25, 25)]);
    expect(drawing.problem).toBe('piece-too-small');
    expect(drawing.badPieces).toHaveLength(1);
    const flagged = drawing.outline[drawing.badPieces[0] ?? -1];
    expect(flagged?.pts.every(([x, y]) => x > 70 && y < 25)).toBe(true);
  });

  it('points out a piece too thin to cut, next to a good one', () => {
    // A chunky blob, and a sliver big enough not to be a crumb, but far too thin.
    const drawing = drawingFromLoops([loop(35, 50, 20, 20), loop(80, 50, 1.5, 25)]);
    expect(drawing.problem).toBe('too-thin');
    expect(drawing.badPieces).toHaveLength(1);
    const flagged = drawing.outline[drawing.badPieces[0] ?? -1];
    expect(flagged?.pts.every(([x]) => x > 70)).toBe(true);
  });

  it('points out the whole drawing when it is too thin as a whole, not by one piece', () => {
    // A single wedge: no part of it is thinner than the limit, but in all it has too little area.
    const wedge: Pt[] = [[22, 50], [24, 52], [28, 58], [33, 66], [31, 66], [26, 60], [23, 55]];
    const drawing = drawingFromLoops([wedge]);
    expect(drawing.problem).toBe('too-thin');
    expect(drawing.badPieces).toEqual([0]);
  });

  it('accepts hand-drawn strips a little thinner than daily outlines, but not much', () => {
    const bars = (width: number) =>
      [20, 46, 72].map((y): Pt[] => [[20, y], [80, y], [80, y + width], [20, y + width]]);
    // About 5.5 thick once fitted: under the outline limit of 6, over the drawing limit of 5.
    expect(drawingFromLoops(bars(5.5)).problem).toBeNull();
    expect(drawingFromLoops(bars(4.5)).problem).toBe('too-thin');
  });

  it('flags no pieces when the drawing is fair', () => {
    expect(drawingFromLoops([loop(40, 50, 25, 22)]).badPieces).toEqual([]);
  });

  it('gives the same shape every time for the same loops, so the server can check it again', () => {
    const loops = [tidyLoop(loop(45, 50, 25, 20)), tidyLoop(loop(60, 40, 12, 12))];
    expect(drawingFromLoops(loops)).toEqual(drawingFromLoops(loops));
  });

  it('calls a drawing too small to read as a shape', () => {
    expect(drawingFromLoops([loop(50, 50, 4, 3)]).problem).toBe('too-small');
    expect(drawingFromLoops([]).problem).toBe('too-small');
  });

  it('points out every piece of a drawing too small as a whole', () => {
    const drawing = drawingFromLoops([loop(50, 50, 1, 5)]);
    expect(drawing.problem).toBe('too-small');
    expect(drawing.badPieces).toEqual([0]);
  });

  it('calls a sliver too thin, but still shows its outline', () => {
    const drawing = drawingFromLoops([loop(50, 50, 40, 2)]);
    expect(drawing.problem).toBe('too-thin');
    expect(drawing.shape).toBeNull();
    expect(drawing.outline.length).toBeGreaterThan(0);
  });

  it('drops a stroke that encloses nothing, as the server would refuse it', () => {
    const straight = Array.from({ length: 30 }, (_, i): Pt => [10 + i * 2, 20 + i]);
    expect(addLoop([], straight)).toEqual([]);
  });

  it('adds no loops past the limit the server accepts', () => {
    const full = Array.from({ length: MAX_LOOPS }, () => tidyLoop(loop(50, 50, 10, 10)));
    expect(addLoop(full, loop(30, 30, 10, 10))).toHaveLength(MAX_LOOPS);
    expect(addLoop(full.slice(1), loop(30, 30, 10, 10))).toHaveLength(MAX_LOOPS);
  });

  it('tidies a loop: on the board, rounded, and within the point limit', () => {
    const tidy = tidyLoop([...loop(50, 50, 60, 30, 1000), [140, 140]]);
    expect(tidy.length).toBeLessThanOrEqual(400);
    for (const [x, y] of tidy) {
      expect(x >= 0 && x <= 100 && y >= 0 && y <= 100).toBe(true);
      expect(Math.round(x * 10)).toBe(x * 10);
    }
  });
});
