import { describe, expect, it } from 'vitest';
import { FIRST_DATE, addDays, puzzleNumber } from './api';
import { type Cut, type Shape, leftShare, shapeArea } from './geometry';
import { createHash } from 'node:crypto';
import { SHAPES_PER_DAY } from './api';
import { OUTLINES, RETURN_AFTER_DAYS, shapeLabel } from './outlines';
import { OUTLINE_QUALITY, isWellFormed } from './quality';
import { difficultyForDate, shapesForDate } from './shapes';

const DAYS = 400;
const dates = Array.from({ length: DAYS }, (_, d) => addDays(FIRST_DATE, d + 1));
/** From this day every puzzle is five outlines (the fourth generator). */
const FIRST_OUTLINE_DATE = '2026-11-23';
/** Days after #1 made by the shape-family generators (v1–v3), all played and fingerprinted. */
const familyDates = dates.filter((date) => date < FIRST_OUTLINE_DATE);
const limitsFor = (date: string) => (date < FIRST_OUTLINE_DATE ? undefined : OUTLINE_QUALITY);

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
  it('keeps every puzzle already played exactly as it was', () => {
    // Fingerprints of the shapes as players saw them on these days.
    const played: Record<string, string> = {
      '2026-11-17': 'e911a5127edd',
      '2026-11-18': '84cd7e15cf58',
      '2026-11-19': '8247bfa63f06',
      '2026-11-20': 'd83b7e1652d0',
      '2026-11-21': 'b746385db43f',
      '2026-11-22': 'fdcd4c3fbd98',
    };
    expect(Object.keys(played)).toEqual([FIRST_DATE, ...familyDates]);
    for (const [date, fingerprint] of Object.entries(played)) {
      const hash = createHash('sha1').update(JSON.stringify(shapesForDate(date))).digest('hex');
      expect(hash.slice(0, 12), date).toBe(fingerprint);
    }
  });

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
      const scores = shapesForDate(date).map((s) => difficultyForDate(date, s));
      for (let i = 1; i < scores.length; i++) {
        expect(scores[i], `${date} shape ${i + 1}`).toBeGreaterThanOrEqual(scores[i - 1] ?? 0);
      }
    }
  });

  it('opens gently and ends hard', () => {
    const first = familyDates.map((date) => difficultyForDate(date, shapesForDate(date)[0]!));
    const last = familyDates.map((date) => difficultyForDate(date, shapesForDate(date)[SHAPES_PER_DAY - 1]!));
    // The newer score rates concave outlines higher, so an opener may reach a little over 5.
    expect(Math.max(...first)).toBeLessThan(6);
    expect(Math.min(...last)).toBeGreaterThan(9);
  });

  it('only ever serves well-formed shapes', () => {
    for (const date of dates) {
      for (const shape of shapesForDate(date)) {
        expect(isWellFormed(shape, limitsFor(date)), `${date} ${shape.kind}`).toBe(true);
      }
    }
  });

  it('keeps shapes with holes out of the first two slots', () => {
    for (const date of dates) {
      const firstHole = shapesForDate(date).findIndex((s) => s.rings.some((r) => r.hole));
      expect(firstHole === -1 || firstHole >= 2, date).toBe(true);
    }
  });

  it('never repeats a shape family within a day', () => {
    for (const date of familyDates) {
      const families = shapesForDate(date).map((s) => (s.kind === 'framed2' ? 'framed' : s.kind));
      expect(new Set(families).size, date).toBe(SHAPES_PER_DAY);
    }
  });
});

describe(`outline puzzles (from ${FIRST_OUTLINE_DATE})`, () => {
  const DAYS = 3000;
  const outlineDates = Array.from({ length: DAYS }, (_, d) => addDays(FIRST_OUTLINE_DATE, d));
  const rounds = outlineDates.map((date) => shapesForDate(date));
  const byId = new Map(OUTLINES.map((o) => [o.id, o]));
  const outlineOf = (shape: Shape) => {
    const outline = byId.get(shape.name ?? '');
    if (!outline) throw new Error(`${shape.name} is not in the outline pool`);
    return outline;
  };

  it('deals five different outlines a day, each with a name to show', () => {
    rounds.forEach((round, i) => {
      expect(new Set(round.map((s) => s.name)).size, outlineDates[i]).toBe(SHAPES_PER_DAY);
      for (const shape of round) expect(shapeLabel(shape), `${shape.name}`).toBe(outlineOf(shape).label);
    });
  });

  it('takes at most one outline from each category a day', () => {
    rounds.forEach((round, i) => {
      expect(new Set(round.map((s) => outlineOf(s).category)).size, outlineDates[i]).toBe(SHAPES_PER_DAY);
    });
  });

  it('never puts look-alikes on the same day', () => {
    rounds.forEach((round, i) => {
      for (const shape of round) {
        const alike = outlineOf(shape).alike;
        for (const other of round) expect(alike, `${shape.name} on ${outlineDates[i]}`).not.toContain(other.name);
      }
    });
  });

  it('never brings an outline back within 30 days', () => {
    expect(RETURN_AFTER_DAYS).toBeGreaterThan(30);
    const lastSeen = new Map<string, number>();
    rounds.forEach((round, i) => {
      for (const shape of round) {
        const id = shape.name ?? '';
        const previous = lastSeen.get(id);
        if (previous !== undefined) expect(i - previous, `${id} on ${outlineDates[i]}`).toBeGreaterThan(30);
        lastSeen.set(id, i);
      }
    });
  });

  it('uses the whole pool, every outline within a year and a half', () => {
    const seen = new Set(rounds.slice(0, 550).flatMap((round) => round.map((s) => s.name)));
    expect(seen.size).toBe(OUTLINES.length);
  });
});
