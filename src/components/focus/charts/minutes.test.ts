import { describe, expect, it } from 'vitest';
import { minuteDomain, minuteTick } from './minutes';

const label = (n: number) => `${n}m`;

describe('focus minute axis', () => {
  it('rounds up to clean steps from zero', () => {
    expect(minuteDomain(0)).toMatchObject({ min: 0, max: 15, step: 15 });
    expect(minuteDomain(50)).toMatchObject({ min: 0, max: 60, step: 15, values: [0, 15, 30, 45, 60] });
    expect(minuteDomain(100)).toMatchObject({ max: 120, step: 30 });
    expect(minuteDomain(200)).toMatchObject({ max: 240, step: 60 });
  });

  it('labels a whole axis in one unit', () => {
    expect(minuteTick(0, 30, label)).toBe('0');
    expect(minuteTick(90, 30, label)).toBe('90m');
    expect(minuteTick(120, 60, label)).toBe('2h');
  });
});
