import { describe, expect, it } from 'vitest';
import { onPodium } from './api';

describe('the podium', () => {
  it('is first, second and third place', () => {
    expect([1, 2, 3].map(onPodium)).toEqual([true, true, true]);
  });

  it('leaves out fourth place and unranked players', () => {
    expect(onPodium(4)).toBe(false);
    expect(onPodium(null)).toBe(false);
  });
});
