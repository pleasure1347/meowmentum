import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysInMonth,
  diffDays,
  eachDay,
  firstOfMonth,
  isDateStr,
  monthGrid,
  msUntilNextMidnight,
  startOfWeek,
  toDateStr,
  weekdayIndex,
} from './dates';

describe('toDateStr', () => {
  it('uses local calendar fields', () => {
    expect(toDateStr(new Date(2026, 11, 9, 23, 59, 59))).toBe('2026-12-09');
    expect(toDateStr(new Date(2026, 11, 10, 0, 0, 0))).toBe('2026-12-10');
    expect(toDateStr(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01');
  });
});

describe('isDateStr', () => {
  it('accepts real dates only', () => {
    expect(isDateStr('2026-12-09')).toBe(true);
    expect(isDateStr('2028-02-29')).toBe(true);
    expect(isDateStr('2026-02-29')).toBe(false);
    expect(isDateStr('2026-13-01')).toBe(false);
    expect(isDateStr('2026-1-01')).toBe(false);
    expect(isDateStr(20261209)).toBe(false);
  });
});

describe('addDays / diffDays', () => {
  it('crosses month, year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-12-09', 0)).toBe('2026-12-09');
  });

  it('measures whole days in both directions', () => {
    expect(diffDays('2026-12-10', '2026-12-09')).toBe(1);
    expect(diffDays('2026-12-09', '2026-12-10')).toBe(-1);
    expect(diffDays('2027-01-01', '2026-01-01')).toBe(365);
    expect(diffDays('2029-01-01', '2028-01-01')).toBe(366);
  });
});

describe('weeks start on Monday', () => {
  it('indexes weekdays from Monday', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-09')).toBe(2); // Wednesday
    expect(weekdayIndex('2026-12-13')).toBe(6); // Sunday
  });

  it('finds the Monday of the week', () => {
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
  });
});

describe('months', () => {
  it('knows month lengths', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 11)).toBe(30);
  });

  it('steps months across years', () => {
    expect(firstOfMonth('2026-12-09')).toBe('2026-12-01');
    expect(addMonths('2026-12-09', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-31', -1)).toBe('2025-12-01');
    expect(addMonths('2026-12-01', -12)).toBe('2025-12-01');
  });

  it('builds a Monday-first grid of full weeks', () => {
    const grid = monthGrid('2026-12-15');
    expect(grid.every((week) => week.length === 7)).toBe(true);
    // 2026-12-01 is a Tuesday → one leading blank.
    expect(grid[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.at(-1)?.at(-1)).toBeNull();
  });
});

describe('eachDay', () => {
  it('is inclusive and empty when reversed', () => {
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(eachDay('2026-12-02', '2026-12-01')).toEqual([]);
  });
});

describe('msUntilNextMidnight', () => {
  it('counts to the next local midnight', () => {
    expect(msUntilNextMidnight(new Date(2026, 11, 9, 23, 59, 0))).toBe(60_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 9, 0, 0, 0))).toBe(86_400_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 31, 23, 0, 0))).toBe(3_600_000);
  });
});
