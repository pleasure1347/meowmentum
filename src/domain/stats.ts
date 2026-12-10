import { addDays, addMonths, firstOfMonth, startOfWeek, weekdayIndex, type DateStr } from '../lib/dates';
import { checkInStreak } from './checkin';
import { openDays } from './habitDays';
import { currentStreak, longestRun } from './streak';
import type { CompletionSource, Habit } from './types';

type StatsHabit = Pick<Habit, 'startDate' | 'nextDayConfirm'>;

/** Done days out of the days that counted, over some span (SPEC §9). */
export interface Rate {
  done: number;
  counted: number;
}

/** The share of counted days that were done; null when no day counted yet. */
export const rateValue = (rate: Rate): number | null => (rate.counted > 0 ? rate.done / rate.counted : null);

export function sumRates(rates: readonly Rate[]): Rate {
  return rates.reduce((sum, r) => ({ done: sum.done + r.done, counted: sum.counted + r.counted }), { done: 0, counted: 0 });
}

/**
 * Completion over [from, to], clamped to the habit's start and today. Closed
 * days always count; an open day (today, or yesterday for next-day habits)
 * counts only once it is done, since the day is not over yet. Over the whole
 * history this is the same rate as `summarizeHabit`.
 */
export function rateBetween(habit: StatsHabit, done: ReadonlySet<DateStr>, from: DateStr, to: DateStr, today: DateStr): Rate {
  const open = new Set(openDays(habit, today));
  const first = from > habit.startDate ? from : habit.startDate;
  const last = to < today ? to : today;
  const rate: Rate = { done: 0, counted: 0 };
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const isDone = done.has(d);
    if (isDone) rate.done++;
    if (isDone || !open.has(d)) rate.counted++;
  }
  return rate;
}

/** The last `days` days, today included: 近 7 / 30 / 365 天. */
export function recentRate(habit: StatsHabit, done: ReadonlySet<DateStr>, today: DateStr, days: number): Rate {
  return rateBetween(habit, done, addDays(today, -(days - 1)), today, today);
}

/** Completion per weekday over the whole history, Monday first (星期分析). */
export function weekdayRates(habit: StatsHabit, done: ReadonlySet<DateStr>, today: DateStr): Rate[] {
  const rates: Rate[] = Array.from({ length: 7 }, () => ({ done: 0, counted: 0 }));
  const open = new Set(openDays(habit, today));
  for (let d = habit.startDate; d <= today; d = addDays(d, 1)) {
    const isDone = done.has(d);
    const rate = rates[weekdayIndex(d)]!;
    if (isDone) rate.done++;
    if (isDone || !open.has(d)) rate.counted++;
  }
  return rates;
}

export interface MonthRate extends Rate {
  /** First day of the month. */
  month: DateStr;
}

/**
 * Completion per calendar month (每月趋势): the last `count` months up to the
 * current one, starting no earlier than the habit's first month.
 */
export function monthlyRates(habit: StatsHabit, done: ReadonlySet<DateStr>, today: DateStr, count = 12): MonthRate[] {
  const current = firstOfMonth(today);
  const earliest = addMonths(current, -(count - 1));
  const startMonth = firstOfMonth(habit.startDate);
  const months: MonthRate[] = [];
  for (let m = startMonth > earliest ? startMonth : earliest; m <= current; m = addMonths(m, 1)) {
    months.push({ month: m, ...rateBetween(habit, done, m, addDays(addMonths(m, 1), -1), today) });
  }
  return months;
}

/**
 * One heatmap cell: `done` and `backfill` (a hollow cell, SPEC §9) are marked
 * days; `missed` is a closed day left empty; `open` is a day that can still be
 * checked; `none` is before the start or in the future.
 */
export type HeatStatus = 'done' | 'backfill' | 'missed' | 'open' | 'none';

export interface HeatCell {
  date: DateStr;
  status: HeatStatus;
}

export function heatStatus(habit: StatsHabit, days: ReadonlyMap<DateStr, CompletionSource>, date: DateStr, today: DateStr): HeatStatus {
  if (date > today || date < habit.startDate) return 'none';
  const source = days.get(date);
  if (source === 'backfill') return 'backfill';
  if (source !== undefined) return 'done';
  return openDays(habit, today).includes(date) ? 'open' : 'missed';
}

/**
 * GitHub-style heatmap: `weeks` columns of seven days (Monday on top), the
 * last column being the current week.
 */
export function heatmapWeeks(
  habit: StatsHabit,
  days: ReadonlyMap<DateStr, CompletionSource>,
  today: DateStr,
  weeks: number,
): HeatCell[][] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const date = addDays(first, w * 7 + i);
      return { date, status: heatStatus(habit, days, date, today) };
    }),
  );
}

type OverviewHabit = Pick<Habit, 'id' | 'startDate' | 'nextDayConfirm' | 'archivedAt' | 'deletedAt'>;

/** The headline numbers over the stats page (SPEC §9). */
export interface StatsOverview {
  /** The active habits pooled over the last 30 days. */
  recent: Rate;
  /** Every check mark from each habit's start to today; archived habits included, deleted ones not. */
  total: number;
  /** The active habit with the longest current streak (the first in list order on a tie); null when none has one. */
  topStreak: { habitId: string; days: number } | null;
  checkInStreak: number;
  /** Longest check-in run ever, the current one included. */
  checkInBest: number;
}

const NO_DAYS: ReadonlySet<DateStr> = new Set();

export function statsOverview(
  habits: readonly OverviewHabit[],
  doneByHabit: ReadonlyMap<string, ReadonlySet<DateStr>>,
  checkInDays: ReadonlySet<DateStr>,
  today: DateStr,
): StatsOverview {
  const live = habits.filter((h) => h.deletedAt === null);
  const active = live.filter((h) => h.archivedAt === null);
  const doneOf = (id: string) => doneByHabit.get(id) ?? NO_DAYS;

  let total = 0;
  for (const h of live) {
    for (const d of doneOf(h.id)) if (d >= h.startDate && d <= today) total++;
  }

  let topStreak: StatsOverview['topStreak'] = null;
  for (const h of active) {
    const days = currentStreak(h, doneOf(h.id), today);
    if (days > 0 && (topStreak === null || days > topStreak.days)) topStreak = { habitId: h.id, days };
  }

  return {
    recent: sumRates(active.map((h) => recentRate(h, doneOf(h.id), today, 30))),
    total,
    topStreak,
    checkInStreak: checkInStreak(checkInDays, today),
    checkInBest: longestRun(checkInDays),
  };
}
