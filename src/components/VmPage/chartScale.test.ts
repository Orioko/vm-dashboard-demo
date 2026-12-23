import { describe, expect, it } from 'vitest';

import { linePath, nearestIndex, niceRateMax } from './chartScale';

describe('chart scale', () => {
  it('rounds the top of a data rate axis up to a readable value', () => {
    expect(niceRateMax(0)).toBe(1024);
    expect(niceRateMax(1500)).toBe(2 * 1024);
    expect(niceRateMax(3.4 * 1024 ** 2)).toBe(5 * 1024 ** 2);
  });

  it('breaks the line where there is no data and keeps lone points visible', () => {
    const path = linePath(
      [1, 2, null, 3, null],
      (index) => index,
      (value) => value,
    );
    expect(path).toBe('M0.0,1.0L1.0,2.0M3.0,3.0h0.01');
  });

  it('finds the point closest to the pointer', () => {
    expect(nearestIndex(52, 100, 11)).toBe(5);
    expect(nearestIndex(-10, 100, 11)).toBe(0);
    expect(nearestIndex(500, 100, 11)).toBe(10);
    expect(nearestIndex(5, 100, 1)).toBe(0);
  });
});
