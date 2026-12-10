import { describe, expect, it } from 'vitest';
import { addDays } from '../../lib/dates';
import { HEAT_GUTTER, heatmapLayout, monthLabels } from './heatmapLayout';

describe('heatmapLayout', () => {
  it('fits a year of weeks on a desktop card and fewer on a phone', () => {
    // Desktop card: 592px wide.
    expect(heatmapLayout(592)).toEqual({ weeks: 52, pitch: 11, cell: 9 });
    // Phone card: 326px wide.
    expect(heatmapLayout(326)).toEqual({ weeks: 28, pitch: 11, cell: 9 });
  });

  it('never shows more than 53 weeks, and grows the cells up to 14px instead', () => {
    expect(heatmapLayout(HEAT_GUTTER + 53 * 13)).toEqual({ weeks: 53, pitch: 13, cell: 11 });
    expect(heatmapLayout(2000)).toEqual({ weeks: 53, pitch: 16, cell: 14 });
  });

  it('keeps one column on a sliver', () => {
    expect(heatmapLayout(0)).toEqual({ weeks: 1, pitch: 11, cell: 9 });
  });
});

describe('monthLabels', () => {
  const mondays = (first: string, n: number) => Array.from({ length: n }, (_, i) => addDays(first, 7 * i));

  it('labels each column whose Monday starts a new month', () => {
    // Mondays: 11-02 … 11-30, then 12-07.
    expect(monthLabels(mondays('2026-11-02', 6))).toEqual([
      { column: 0, month: '2026-11-01' },
      { column: 5, month: '2026-12-01' },
    ]);
  });

  it('drops the leftmost label when the next one would overlap it', () => {
    // 2025-12-22 and 12-29 are December, 2026-01-05 is January: only two columns apart.
    expect(monthLabels(mondays('2025-12-22', 4))).toEqual([{ column: 2, month: '2026-01-01' }]);
    expect(monthLabels(mondays('2025-12-15', 4))).toEqual([
      { column: 0, month: '2025-12-01' },
      { column: 3, month: '2026-01-01' },
    ]);
  });

  it('handles an empty grid', () => {
    expect(monthLabels([])).toEqual([]);
  });
});
