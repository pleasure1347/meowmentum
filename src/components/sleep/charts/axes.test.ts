import { describe, expect, it } from 'vitest';
import { makePlot } from '../../charts/Chart';
import { consecutiveRuns, HOUR_STEPS, monthSpan, nightAxis, niceDomain, signedHours } from './axes';

describe('sleep chart axes', () => {
  it('rounds a minutes range out to whole-hour ticks', () => {
    expect(niceDomain(390, 510, HOUR_STEPS)).toMatchObject({ min: 360, max: 540, step: 60 });
    expect(niceDomain(0, 600, HOUR_STEPS)).toMatchObject({ min: 0, max: 720, step: 180 });
    expect(niceDomain(480, 480, HOUR_STEPS)).toMatchObject({ min: 480, max: 540 });
  });

  it('places nights on calendar slots, gaps included', () => {
    const plot = makePlot(142, 100); // 88px wide plot
    const axis = nightAxis('2026-12-01', '2026-12-04', plot);
    expect(axis.days).toBe(4);
    expect(axis.x('2026-12-01')).toBe(plot.left + 11);
    expect(axis.x('2026-12-04')).toBe(plot.left + 77);
  });

  it('breaks lines at unlogged nights', () => {
    const runs = consecutiveRuns([{ night: '2026-12-01' }, { night: '2026-12-02' }, { night: '2026-12-04' }]);
    expect(runs.map((r) => r.length)).toEqual([2, 1]);
  });

  it('formats signed hours with a real minus sign', () => {
    expect(signedHours(90)).toBe('1.5h');
    expect(signedHours(-120)).toBe('−2h');
    expect(signedHours(2)).toBe('0');
  });

  it('lists every month in a span, across a new year', () => {
    expect(monthSpan('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthSpan('2026-12', '2026-12')).toEqual(['2026-12']);
  });
});
