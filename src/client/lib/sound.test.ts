import { describe, expect, it } from 'vitest';
import { errorOf, gradeOf } from '../../shared/api';
import { CREAK_STEP, nextCreak, verdictFor } from './sound';

describe('verdict sounds', () => {
  const verdictOf = (share: number) => verdictFor(errorOf(share), gradeOf(errorOf(share)));

  it('saves the fanfare for perfect halves', () => {
    expect(verdictOf(50)).toBe('perfect');
    expect(verdictOf(50.1)).toBe('great');
  });

  it('follows the grade shown on screen', () => {
    expect(verdictOf(52)).toBe('good');
    expect(verdictOf(45)).toBe('okay');
    expect(verdictOf(30)).toBe('rough');
  });
});

describe('spring creaks while dragging', () => {
  /** Lengths a drag passes through, and which of them creak. */
  const creaks = (lengths: number[]): boolean[] => {
    let reached = 0;
    return lengths.map((length) => {
      const next = nextCreak(reached, length);
      reached = next.reached;
      return next.creak;
    });
  };

  it('creaks once for each step the line grows', () => {
    const s = CREAK_STEP;
    expect(creaks([s * 0.5, s * 1.2, s * 1.6, s * 2.1])).toEqual([false, true, false, true]);
  });

  it('stays quiet while the line shortens, and creaks again when it grows back', () => {
    const s = CREAK_STEP;
    expect(creaks([s * 3.2, s * 2.1, s * 1.5, s * 2.4])).toEqual([true, false, false, true]);
  });
});
