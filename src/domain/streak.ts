import { addDays, diffDays, type DateStr } from '../lib/dates';
import { openDays } from './habitDays';
import type { Habit } from './types';

type StreakHabit = Pick<Habit, 'startDate' | 'nextDayConfirm'>;

/**
 * Consecutive completed days ending now. Open days (today, plus yesterday for
 * next-day-confirm habits) that are not done yet are skipped rather than
 * breaking the streak: the day is not over.
 */
export function currentStreak(habit: StreakHabit, done: ReadonlySet<DateStr>, today: DateStr): number {
  const open = new Set(openDays(habit, today));
  let count = 0;
  for (let d = today; d >= habit.startDate; d = addDays(d, -1)) {
    if (done.has(d)) count++;
    else if (!open.has(d)) break;
  }
  return count;
}

/** Longest run of consecutive completed days in history. */
export function longestRun(done: Iterable<DateStr>): number {
  const sorted = [...new Set(done)].sort();
  let best = 0;
  let run = 0;
  let prev: DateStr | null = null;
  for (const d of sorted) {
    run = prev !== null && diffDays(d, prev) === 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}

export interface HabitSummary {
  current: number;
  best: number;
  total: number;
  /** Done days ÷ days that counted (closed days + open days already done); null before any day counted. */
  rate: number | null;
}

export function summarizeHabit(habit: StreakHabit, done: ReadonlySet<DateStr>, today: DateStr): HabitSummary {
  const doneInRange = [...done].filter((d) => d >= habit.startDate && d <= today);
  const current = currentStreak(habit, done, today);
  const best = Math.max(longestRun(doneInRange), current);

  const open = openDays(habit, today);
  const lastClosed = addDays(today, -(1 + (open.length > 1 ? 1 : 0)));
  const closedDays = lastClosed >= habit.startDate ? diffDays(lastClosed, habit.startDate) + 1 : 0;
  const openDone = open.filter((d) => done.has(d)).length;
  const counted = closedDays + openDone;

  return {
    current,
    best,
    total: doneInRange.length,
    rate: counted > 0 ? doneInRange.length / counted : null,
  };
}
