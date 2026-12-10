import { describe, expect, it } from 'vitest';
import { weekdayIndex } from '../lib/dates';
import { heatmapWeeks, monthlyRates, rateBetween, rateValue, recentRate, statsOverview, sumRates, weekdayRates } from './stats';
import { summarizeHabit } from './streak';
import type { CompletionSource } from './types';

// 2026-12-09 is a Wednesday.
const TODAY = '2026-12-09';
const daily = { startDate: '2026-12-01', nextDayConfirm: false };
const nextDay = { startDate: '2026-12-01', nextDayConfirm: true };
const set = (...dates: string[]) => new Set(dates);

describe('rateBetween', () => {
  it('counts closed days, and today only once it is done', () => {
    expect(rateBetween(daily, set('2026-12-01', '2026-12-02', '2026-12-05'), '2026-12-01', TODAY, TODAY)).toEqual({ done: 3, counted: 8 });
    expect(rateBetween(daily, set('2026-12-01', TODAY), '2026-12-01', TODAY, TODAY)).toEqual({ done: 2, counted: 9 });
  });

  it('keeps yesterday open for next-day habits', () => {
    expect(rateBetween(nextDay, set('2026-12-08'), '2026-12-01', TODAY, TODAY)).toEqual({ done: 1, counted: 8 });
    expect(rateBetween(nextDay, set(), '2026-12-01', TODAY, TODAY)).toEqual({ done: 0, counted: 7 });
  });

  it('clamps the span to the start date and today', () => {
    expect(rateBetween(daily, set('2026-12-03'), '2026-11-01', '2027-01-01', TODAY)).toEqual({ done: 1, counted: 8 });
    expect(rateBetween(daily, set(), '2026-12-10', '2026-12-20', TODAY)).toEqual({ done: 0, counted: 0 });
  });

  it('matches the all-time rate of summarizeHabit', () => {
    const done = set('2026-12-01', '2026-12-04', '2026-12-07', '2026-12-08');
    for (const habit of [daily, nextDay]) {
      const r = rateBetween(habit, done, habit.startDate, TODAY, TODAY);
      expect(rateValue(r)).toBe(summarizeHabit(habit, done, TODAY).rate);
    }
  });
});

describe('recentRate', () => {
  it('covers the last N days with today included', () => {
    const done = set('2026-12-02', '2026-12-03', '2026-12-09');
    // 12-03 … 12-09: seven days, all closed or done.
    expect(recentRate(daily, done, TODAY, 7)).toEqual({ done: 2, counted: 7 });
    expect(recentRate(daily, done, TODAY, 1)).toEqual({ done: 1, counted: 1 });
  });

  it('only counts days since the start for a young habit', () => {
    expect(recentRate(daily, set('2026-12-01'), TODAY, 30)).toEqual({ done: 1, counted: 8 });
  });
});

describe('rateValue and sumRates', () => {
  it('is null before any day counted', () => {
    expect(rateValue({ done: 0, counted: 0 })).toBeNull();
    expect(rateValue({ done: 1, counted: 4 })).toBe(0.25);
  });

  it('adds rates up', () => {
    expect(sumRates([{ done: 1, counted: 2 }, { done: 3, counted: 5 }])).toEqual({ done: 4, counted: 7 });
    expect(sumRates([])).toEqual({ done: 0, counted: 0 });
  });
});

describe('weekdayRates', () => {
  it('splits the history by weekday, Monday first', () => {
    // 12-01 and 12-08 are Tuesdays, 12-07 is a Monday.
    const done = set('2026-12-01', '2026-12-07', '2026-12-08');
    const rates = weekdayRates(daily, done, TODAY);
    expect(rates).toHaveLength(7);
    expect(rates[weekdayIndex('2026-12-07')]).toEqual({ done: 1, counted: 1 }); // Monday
    expect(rates[weekdayIndex('2026-12-01')]).toEqual({ done: 2, counted: 2 }); // Tuesdays 12-01, 12-08
    expect(rates[weekdayIndex(TODAY)]).toEqual({ done: 0, counted: 1 }); // Wednesday 12-02; today is still open
  });

  it('adds up to the all-time rate', () => {
    const done = set('2026-12-01', '2026-12-04', '2026-12-09');
    expect(sumRates(weekdayRates(daily, done, TODAY))).toEqual(rateBetween(daily, done, daily.startDate, TODAY, TODAY));
  });
});

describe('monthlyRates', () => {
  it('starts at the habit’s first month and ends with the current one', () => {
    const habit = { startDate: '2026-10-15', nextDayConfirm: false };
    const done = set('2026-10-15', '2026-10-16', '2026-11-01', TODAY);
    expect(monthlyRates(habit, done, TODAY)).toEqual([
      { month: '2026-10-01', done: 2, counted: 17 },
      { month: '2026-11-01', done: 1, counted: 30 },
      { month: '2026-12-01', done: 1, counted: 9 },
    ]);
  });

  it('keeps only the last `count` months of an old habit', () => {
    const habit = { startDate: '2024-01-01', nextDayConfirm: false };
    const months = monthlyRates(habit, set(), TODAY, 12);
    expect(months).toHaveLength(12);
    expect(months[0]!.month).toBe('2026-01-01');
    expect(months.at(-1)!.month).toBe('2026-12-01');
  });
});

describe('heatmapWeeks', () => {
  const days = new Map<string, CompletionSource>([
    ['2026-12-01', 'on-time'],
    ['2026-12-02', 'backfill'],
    ['2026-12-08', 'next-day'],
  ]);

  it('lays out whole weeks, Monday on top, ending with this week', () => {
    const weeks = heatmapWeeks(daily, days, TODAY, 3);
    expect(weeks).toHaveLength(3);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]!.date).toBe('2026-11-23');
    expect(weekdayIndex(weeks[0]![0]!.date)).toBe(0);
    expect(weeks[2]!.map((c) => c.date)).toContain(TODAY);
    expect(weeks[2]![6]!.date).toBe('2026-12-13');
  });

  it('marks done, hollow backfills, missed, open and out-of-range days', () => {
    const cells = new Map(heatmapWeeks(daily, days, TODAY, 3).flat().map((c) => [c.date, c.status]));
    expect(cells.get('2026-11-30')).toBe('none'); // before the start
    expect(cells.get('2026-12-01')).toBe('done');
    expect(cells.get('2026-12-02')).toBe('backfill');
    expect(cells.get('2026-12-03')).toBe('missed');
    expect(cells.get('2026-12-08')).toBe('done');
    expect(cells.get(TODAY)).toBe('open');
    expect(cells.get('2026-12-10')).toBe('none'); // future
  });

  it('keeps yesterday open for next-day habits', () => {
    const cells = new Map(heatmapWeeks(nextDay, new Map(), TODAY, 1).flat().map((c) => [c.date, c.status]));
    expect(cells.get('2026-12-08')).toBe('open');
    expect(cells.get('2026-12-07')).toBe('missed');
  });
});

describe('statsOverview', () => {
  const habit = (id: string, extra: Partial<{ startDate: string; archivedAt: number | null; deletedAt: number | null }> = {}) => ({
    id,
    startDate: '2026-12-01',
    nextDayConfirm: false,
    archivedAt: null,
    deletedAt: null,
    ...extra,
  });

  it('pools the last 30 days of the active habits and counts every check mark', () => {
    const habits = [habit('a'), habit('b'), habit('old', { archivedAt: 1 }), habit('gone', { deletedAt: 1 })];
    const done = new Map([
      ['a', set('2026-12-07', '2026-12-08', TODAY)],
      ['b', set('2026-12-01')],
      ['old', set('2026-12-02', '2026-12-03')],
      ['gone', set('2026-12-04')],
    ]);
    const overview = statsOverview(habits, done, set(), TODAY);
    // a: 3 of 9 (today done), b: 1 of 8 (today open). Archived and deleted habits stay out.
    expect(overview.recent).toEqual({ done: 4, counted: 17 });
    // Archived habits keep their marks in the total; deleted ones don't.
    expect(overview.total).toBe(3 + 1 + 2);
  });

  it('only counts marks from each habit’s start to today', () => {
    const done = new Map([['a', set('2026-11-30', '2026-12-01', '2026-12-10')]]);
    expect(statsOverview([habit('a')], done, set(), TODAY).total).toBe(1);
  });

  it('finds the active habit with the longest current streak, first in list order on a tie', () => {
    const habits = [habit('a'), habit('b'), habit('c'), habit('old', { archivedAt: 1 })];
    const done = new Map([
      ['a', set('2026-12-07', '2026-12-08')],
      ['b', set('2026-12-06', '2026-12-07', '2026-12-08')],
      ['c', set('2026-12-07', '2026-12-08', TODAY)],
      ['old', set('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08')],
    ]);
    expect(statsOverview(habits, done, set(), TODAY).topStreak).toEqual({ habitId: 'b', days: 3 });
    expect(statsOverview([habit('a')], new Map(), set(), TODAY).topStreak).toBeNull();
  });

  it('reports the check-in streak and the best run', () => {
    const checkIns = set('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-12-07', '2026-12-08');
    const overview = statsOverview([], new Map(), checkIns, TODAY);
    expect(overview.checkInStreak).toBe(2);
    expect(overview.checkInBest).toBe(4);
    expect(overview.recent).toEqual({ done: 0, counted: 0 });
  });
});
