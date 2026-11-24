import { describe, expect, it } from 'vitest';
import { MAX_DRAWN_POINTS, crossesItself, shapeFromDrawing } from './drawing';
import type { Pt } from './geometry';

/** A loop as a finger would trace it: many close points round an ellipse. */
const loop = (cx: number, cy: number, rx: number, ry: number, steps = 120): Pt[] =>
  Array.from({ length: steps }, (_, i): Pt => {
    const t = (i / steps) * Math.PI * 2;
    return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
  });

describe('shapes drawn by players', () => {
  it('turns a fair loop into a centred puzzle shape', () => {
    const made = shapeFromDrawing(loop(40, 55, 25, 18));
    if (!('shape' in made)) throw new Error(`rejected: ${made.problem}`);
    const pts = made.shape.rings[0]?.pts ?? [];
    expect(made.shape.rings).toHaveLength(1);
    expect(pts.length).toBeLessThanOrEqual(MAX_DRAWN_POINTS);
    for (const [x, y] of pts) expect(x >= 15 && x <= 85 && y >= 15 && y <= 85).toBe(true);
  });

  it('gives the same shape when the server checks it again', () => {
    const made = shapeFromDrawing(loop(50, 50, 30, 22));
    if (!('shape' in made)) throw new Error(`rejected: ${made.problem}`);
    const again = shapeFromDrawing(made.shape.rings[0]?.pts ?? []);
    expect(again).toEqual(made);
  });

  it('refuses a loop that crosses itself', () => {
    // A figure of eight: one stroke that crosses in the middle.
    const eight = Array.from({ length: 120 }, (_, i): Pt => {
      const t = (i / 120) * Math.PI * 2;
      return [50 + Math.sin(t) * 30, 50 + Math.sin(t) * Math.cos(t) * 25];
    });
    expect(shapeFromDrawing(eight)).toEqual({ problem: 'crossing' });
  });

  it('refuses a scribble too small to read as a shape', () => {
    expect(shapeFromDrawing(loop(50, 50, 4, 3))).toEqual({ problem: 'too-small' });
    expect(shapeFromDrawing([[10, 10], [20, 20]])).toEqual({ problem: 'too-small' });
  });

  it('refuses a sliver too thin to cut fairly', () => {
    expect(shapeFromDrawing(loop(50, 50, 40, 2))).toEqual({ problem: 'unfair' });
  });
});

describe('crossing check', () => {
  it('passes a square and catches a bow tie', () => {
    expect(crossesItself([[0, 0], [10, 0], [10, 10], [0, 10]])).toBe(false);
    expect(crossesItself([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(true);
  });
});
