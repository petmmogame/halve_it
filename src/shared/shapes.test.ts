import { describe, expect, it } from 'vitest';
import { FIRST_DATE, addDays, puzzleNumber } from './api';
import { type Cut, type Shape, leftShare, shapeArea } from './geometry';
import { SHAPES_PER_DAY, difficulty, isWellFormed, shapesForDate } from './shapes';
import { SILHOUETTES } from './silhouettes';

const DAYS = 400;
const dates = Array.from({ length: DAYS }, (_, d) => addDays(FIRST_DATE, d + 1));

describe('geometry', () => {
  const square: Shape = {
    kind: 'test',
    rings: [{ pts: [[0, 0], [10, 0], [10, 10], [0, 10]], hole: false }],
  };

  it('splits a square evenly down the middle', () => {
    expect(leftShare(square, [5, -5, 5, 15])).toBe(50);
    expect(Math.round(leftShare(square, [0, 2.5, 10, 2.5]))).toBe(75);
  });

  it('counts puzzle numbers from the first date', () => {
    expect(puzzleNumber(FIRST_DATE)).toBe(1);
    expect(puzzleNumber(addDays(FIRST_DATE, 30))).toBe(31);
  });
});

describe('quality gate', () => {
  const solid = (pts: [number, number][]): Shape => ({ kind: 'test', rings: [{ pts, hole: false }] });

  it('accepts a sturdy shape', () => {
    expect(isWellFormed(solid([[16, 16], [84, 16], [84, 84], [16, 84]]))).toBe(true);
  });

  it('rejects a thin sliver', () => {
    expect(isWellFormed(solid([[16, 46], [84, 46], [84, 54], [16, 54]]))).toBe(false);
  });

  it('rejects a pair with a crumb-sized piece', () => {
    const shape: Shape = {
      kind: 'test',
      rings: [
        { pts: [[16, 16], [70, 16], [70, 84], [16, 84]], hole: false },
        { pts: [[76, 46], [84, 46], [84, 54], [76, 54]], hole: false },
      ],
    };
    expect(isWellFormed(shape)).toBe(false);
  });

  it('rejects a hole that nearly breaks through the edge', () => {
    const shape: Shape = {
      kind: 'test',
      rings: [
        { pts: [[16, 16], [84, 16], [84, 84], [16, 84]], hole: false },
        { pts: [[60, 40], [82, 40], [82, 60], [60, 60]], hole: true },
      ],
    };
    expect(isWellFormed(shape)).toBe(false);
  });
});

describe('daily shapes', () => {
  it('keeps puzzle #1 exactly as it was first played', () => {
    expect(shapesForDate(FIRST_DATE).map((s) => s.kind)).toEqual([
      'polygon',
      'ortho',
      'blob',
      'pair',
      'holed',
    ]);
  });

  it('gives every day five fair, on-board shapes, the same for everyone', () => {
    for (const date of dates) {
      const shapes = shapesForDate(date);
      expect(shapes).toHaveLength(SHAPES_PER_DAY);
      expect(shapes).toEqual(shapesForDate(date));
      for (const shape of shapes) {
        expect(shapeArea(shape), `${date} ${shape.kind} too small`).toBeGreaterThan(250);
        for (const ring of shape.rings) {
          for (const [x, y] of ring.pts) {
            expect(x >= 10 && x <= 90 && y >= 10 && y <= 90, `${date} ${shape.kind} off board`).toBe(true);
          }
        }
        // Both sides of a cut add up to the whole, and sweeping a cut across crosses 50%.
        const up: Cut = [50, 0, 50, 100];
        const down: Cut = [50, 100, 50, 0];
        expect(leftShare(shape, up) + leftShare(shape, down)).toBeCloseTo(100, 6);
        let below = false;
        let above = false;
        for (let x = 10; x <= 90; x += 0.5) {
          const share = leftShare(shape, [x, 0, x, 100]);
          if (share <= 50) below = true;
          if (share >= 50) above = true;
        }
        expect(below && above, `${date} ${shape.kind} has no halving cut`).toBe(true);
      }
    }
  });

  it('runs from easiest to hardest every day', () => {
    for (const date of dates) {
      const scores = shapesForDate(date).map(difficulty);
      for (let i = 1; i < scores.length; i++) {
        expect(scores[i], `${date} shape ${i + 1}`).toBeGreaterThanOrEqual(scores[i - 1] ?? 0);
      }
    }
  });

  it('opens gently and ends hard', () => {
    const first = dates.map((date) => difficulty(shapesForDate(date)[0]!));
    const last = dates.map((date) => difficulty(shapesForDate(date)[SHAPES_PER_DAY - 1]!));
    expect(Math.max(...first)).toBeLessThan(5);
    expect(Math.min(...last)).toBeGreaterThan(9);
  });

  it('only ever serves well-formed shapes', () => {
    for (const date of dates) {
      for (const shape of shapesForDate(date)) {
        expect(isWellFormed(shape), `${date} ${shape.kind}`).toBe(true);
      }
    }
  });

  it('keeps shapes with holes out of the first two slots', () => {
    for (const date of dates) {
      const firstHole = shapesForDate(date).findIndex((s) => s.rings.some((r) => r.hole));
      expect(firstHole === -1 || firstHole >= 2, date).toBe(true);
    }
  });

  it('brings in the newer families regularly', () => {
    const kinds = new Set(dates.flatMap((date) => shapesForDate(date).map((s) => s.kind)));
    for (const kind of ['framed', 'cluster', 'silhouette']) expect(kinds.has(kind), kind).toBe(true);
  });

  it('can draw every silhouette', () => {
    const names = new Set(
      dates.flatMap((date) => shapesForDate(date).flatMap((s) => (s.name ? [s.name] : [])))
    );
    expect(names.size).toBe(SILHOUETTES.length);
  });

  it('varies the opening shape family', () => {
    const openers = new Set(dates.map((date) => shapesForDate(date)[0]?.kind));
    expect(openers.size).toBeGreaterThanOrEqual(3);
  });

  it('never repeats a shape family within a day', () => {
    for (const date of dates) {
      const kinds = shapesForDate(date).map((s) => s.kind);
      expect(new Set(kinds).size, date).toBe(SHAPES_PER_DAY);
    }
  });
});
