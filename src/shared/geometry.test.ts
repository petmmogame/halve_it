import { describe, expect, it } from 'vitest';
import { type Shape, cutShare } from './geometry';

const square: Shape = {
  kind: 'test',
  rings: [{ hole: false, pts: [[20, 20], [80, 20], [80, 80], [20, 80]] }],
};

describe('cutShare', () => {
  it('gives the share left of a cut, rounded to one decimal place', () => {
    expect(cutShare(square, [50, 0, 50, 100])).toBe(50);
    expect(cutShare(square, [40, 0, 40, 100])).toBe(33.3);
  });

  it('refuses a cut that misses the shape', () => {
    expect(cutShare(square, [10, 0, 10, 100])).toBeNull();
    expect(cutShare(square, [90, 0, 90, 100])).toBeNull();
  });

  it('refuses a cut that only shaves a sliver off the edge', () => {
    expect(cutShare(square, [20.1, 0, 20.1, 100])).toBeNull();
  });

  it('refuses values that are not cuts', () => {
    expect(cutShare(square, [50, 50, 50, 50])).toBeNull();
    expect(cutShare(square, [50, 0, 50])).toBeNull();
    expect(cutShare(square, 'cut')).toBeNull();
  });
});
