import { describe, expect, it } from 'vitest';
import { classifyDay, dueDay, openDays, sourceForDay, validateHabitName } from './habitDays';
import { currentStreak, longestRun, summarizeHabit } from './streak';
import { nextHabitColor } from './habitColors';

const TODAY = '2026-12-09';
const daily = { startDate: '2026-11-01', nextDayConfirm: false };
const nextDay = { startDate: '2026-11-01', nextDayConfirm: true };
const set = (...dates: string[]) => new Set(dates);

describe('classifyDay', () => {
  it('separates future, before-start, today and past', () => {
    expect(classifyDay(daily, '2026-12-10', TODAY)).toBe('future');
    expect(classifyDay(daily, '2026-10-31', TODAY)).toBe('before-start');
    expect(classifyDay(daily, TODAY, TODAY)).toBe('today');
    expect(classifyDay(daily, '2026-12-08', TODAY)).toBe('past');
  });

  it('keeps yesterday open only for next-day-confirm habits', () => {
    expect(classifyDay(nextDay, '2026-12-08', TODAY)).toBe('confirmable');
    expect(classifyDay(nextDay, '2026-12-07', TODAY)).toBe('past');
  });

  it('never opens a day before the start, even for next-day confirm', () => {
    const fresh = { startDate: TODAY, nextDayConfirm: true };
    expect(classifyDay(fresh, '2026-12-08', TODAY)).toBe('before-start');
    expect(openDays(fresh, TODAY)).toEqual([TODAY]);
  });

  it('makes yesterday the due day for next-day-confirm habits', () => {
    expect(dueDay(daily, TODAY)).toBe(TODAY);
    expect(dueDay(nextDay, TODAY)).toBe('2026-12-08');
    expect(dueDay({ startDate: TODAY, nextDayConfirm: true }, TODAY)).toBe(TODAY);
  });

  it('maps day kinds to completion sources', () => {
    expect(sourceForDay('today')).toBe('on-time');
    expect(sourceForDay('confirmable')).toBe('next-day');
    expect(sourceForDay('past')).toBe('backfill');
    expect(sourceForDay('future')).toBeNull();
    expect(sourceForDay('before-start')).toBeNull();
  });
});

describe('currentStreak', () => {
  it('counts back from today when today is done', () => {
    expect(currentStreak(daily, set('2026-12-07', '2026-12-08', TODAY), TODAY)).toBe(3);
  });

  it('does not break while today is still open', () => {
    expect(currentStreak(daily, set('2026-12-07', '2026-12-08'), TODAY)).toBe(2);
  });

  it('breaks on a missed closed day', () => {
    expect(currentStreak(daily, set('2026-12-06', TODAY), TODAY)).toBe(1);
    expect(currentStreak(daily, set('2026-12-06', '2026-12-07'), TODAY)).toBe(0);
  });

  it('keeps yesterday open for next-day-confirm habits', () => {
    // Yesterday not confirmed yet → streak survives through the day before.
    expect(currentStreak(nextDay, set('2026-12-06', '2026-12-07'), TODAY)).toBe(2);
    // A closed miss two days ago still breaks it.
    expect(currentStreak(nextDay, set('2026-12-05', '2026-12-06'), TODAY)).toBe(0);
  });

  it('counts backfilled days like any other done day', () => {
    // Sources don't matter to the streak; only presence in the done set.
    expect(currentStreak(daily, set('2026-12-08', TODAY), TODAY)).toBe(2);
  });

  it('stops at the start date', () => {
    const fresh = { startDate: '2026-12-08', nextDayConfirm: false };
    expect(currentStreak(fresh, set('2026-12-07', '2026-12-08', TODAY), TODAY)).toBe(2);
  });

  it('is zero with no completions', () => {
    expect(currentStreak(daily, set(), TODAY)).toBe(0);
  });
});

describe('longestRun', () => {
  it('finds the longest consecutive run, ignoring order and duplicates', () => {
    expect(longestRun(['2026-12-03', '2026-12-01', '2026-12-02', '2026-12-05', '2026-12-02'])).toBe(3);
    expect(longestRun([])).toBe(0);
    expect(longestRun(['2026-12-31', '2027-01-01'])).toBe(2);
  });
});

describe('summarizeHabit', () => {
  it('reports current, best, total and rate', () => {
    const habit = { startDate: '2026-12-01', nextDayConfirm: false };
    // Dec 1–3 done, 4 missed, 5–8 done, today (9) open and not done.
    const done = set('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08');
    expect(summarizeHabit(habit, done, TODAY)).toEqual({ current: 4, best: 4, total: 7, rate: 7 / 8 });
  });

  it('counts an open day in the rate only once it is done', () => {
    const habit = { startDate: TODAY, nextDayConfirm: false };
    expect(summarizeHabit(habit, set(), TODAY).rate).toBeNull();
    expect(summarizeHabit(habit, set(TODAY), TODAY).rate).toBe(1);
  });

  it('lets the current streak beat a broken history run for next-day-confirm habits', () => {
    // Today done, yesterday still open, day before done → current 2, runs of 1.
    const done = set('2026-12-07', TODAY);
    const s = summarizeHabit(nextDay, done, TODAY);
    expect(s.current).toBe(2);
    expect(s.best).toBe(2);
  });

  it('ignores stray dates outside [start, today]', () => {
    const habit = { startDate: '2026-12-08', nextDayConfirm: false };
    expect(summarizeHabit(habit, set('2026-12-01', '2026-12-08', '2026-12-25'), TODAY).total).toBe(1);
  });
});

describe('validateHabitName', () => {
  it('requires a non-blank name within the limit', () => {
    expect(validateHabitName('  ')).toBe('empty');
    expect(validateHabitName('看 5 页书')).toBeNull();
    expect(validateHabitName('字'.repeat(30))).toBeNull();
    expect(validateHabitName('字'.repeat(31))).toBe('too-long');
  });
});

describe('nextHabitColor', () => {
  it('walks the palette in fixed order, then reuses the least used', () => {
    expect(nextHabitColor([])).toBe('violet');
    expect(nextHabitColor(['violet'])).toBe('orange');
    expect(nextHabitColor(['orange'])).toBe('violet');
    const all = ['violet', 'orange', 'aqua', 'yellow', 'magenta', 'green', 'blue', 'red'] as const;
    expect(nextHabitColor([...all])).toBe('violet');
    expect(nextHabitColor([...all, 'violet'])).toBe('orange');
  });
});
