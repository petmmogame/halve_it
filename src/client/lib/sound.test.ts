import { describe, expect, it } from 'vitest';
import { errorOf, gradeOf } from '../../shared/api';
import { stretchPitch, verdictFor } from './sound';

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

describe('rubber-band stretch', () => {
  it('rises in pitch as the line gets longer', () => {
    expect(stretchPitch(40)).toBeGreaterThan(stretchPitch(10));
    expect(stretchPitch(120)).toBeGreaterThan(stretchPitch(40));
  });

  it('stops rising past the longest line the board allows', () => {
    expect(stretchPitch(500)).toBe(stretchPitch(140));
  });
});
