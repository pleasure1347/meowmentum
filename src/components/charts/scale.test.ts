import { describe, expect, it } from 'vitest';
import { barPath, barWidthFor, linear, pickStep, rangePath, spreadIndexes, ticks } from './scale';

describe('chart scale helpers', () => {
  it('maps linearly, and a flat domain to the middle', () => {
    expect(linear(0, 10, 100, 0)(5)).toBe(50);
    expect(linear(3, 3, 0, 80)(3)).toBe(40);
  });
  it('makes ticks on clean multiples', () => {
    expect(ticks(270, 600, 60)).toEqual([300, 360, 420, 480, 540, 600]);
    expect(pickStep(360, [60, 120, 180])).toBe(120);
  });
  it('spreads axis labels and keeps both ends', () => {
    expect(spreadIndexes(4, 5)).toEqual([0, 1, 2, 3]);
    expect(spreadIndexes(30, 5)).toEqual([0, 7, 15, 22, 29]);
  });
  it('leaves air between bars and caps their thickness', () => {
    expect(barWidthFor(20)).toBe(12);
    expect(barWidthFor(80)).toBe(24);
    expect(barWidthFor(1)).toBe(1);
  });
  it('draws nothing for empty bars and rounds only data ends', () => {
    expect(barPath(0, 20, 100, 100)).toBe('');
    expect(barPath(0, 20, 100, 40)).toContain('V100Z');
    expect(rangePath(0, 10, 10, 10)).toBe('');
    expect(rangePath(0, 10, 20, 80)).toMatch(/^M0,/);
  });
});
