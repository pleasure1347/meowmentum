import { addDays, type DateStr } from '../lib/dates';
import type { CompletionSource, Habit } from './types';

/**
 * What a calendar day means for a habit, relative to `today`:
 * - `future`: not reachable yet
 * - `before-start`: before the habit existed; never counted
 * - `today`: open for a normal check
 * - `confirmable`: yesterday of a next-day-confirm habit; still free to record
 * - `past`: closed; recording it now is a backfill
 */
export type DayKind = 'future' | 'before-start' | 'today' | 'confirmable' | 'past';

type DayRules = Pick<Habit, 'startDate' | 'nextDayConfirm'>;

export function classifyDay(habit: DayRules, date: DateStr, today: DateStr): DayKind {
  if (date > today) return 'future';
  if (date < habit.startDate) return 'before-start';
  if (date === today) return 'today';
  if (habit.nextDayConfirm && date === addDays(today, -1)) return 'confirmable';
  return 'past';
}

/** Source recorded when marking a day of this kind done; null = not markable. */
export function sourceForDay(kind: DayKind): CompletionSource | null {
  switch (kind) {
    case 'today':
      return 'on-time';
    case 'confirmable':
      return 'next-day';
    case 'past':
      return 'backfill';
    case 'future':
    case 'before-start':
      return null;
  }
}

/** Days that are still open (not yet final) — an unchecked open day never breaks a streak. */
export function openDays(habit: DayRules, today: DateStr): DateStr[] {
  const days = [today];
  const yesterday = addDays(today, -1);
  if (habit.nextDayConfirm && yesterday >= habit.startDate) days.push(yesterday);
  return days.filter((d) => d >= habit.startDate);
}

/**
 * The day whose result is "due" today, for daily progress: today for normal
 * habits; yesterday for next-day-confirm habits (last night's 早睡 is what you
 * can actually confirm this morning). Falls back to today before the start.
 */
export function dueDay(habit: DayRules, today: DateStr): DateStr {
  const yesterday = addDays(today, -1);
  return habit.nextDayConfirm && yesterday >= habit.startDate ? yesterday : today;
}

export const HABIT_NAME_MAX = 30;

export type HabitNameError = 'empty' | 'too-long';

export function validateHabitName(name: string): HabitNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'empty';
  if ([...trimmed].length > HABIT_NAME_MAX) return 'too-long';
  return null;
}
