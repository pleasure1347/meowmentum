import type { DateStr } from '../lib/dates';
import { isTimeStr, type TimeStr } from './sleep';
import type { Habit } from './types';

/**
 * Reminders (SPEC §12): a daily one (default 21:30) when habits are still
 * unchecked, plus a habit's own time. On a computer they show inside the app;
 * iPhone push arrives with sync (2b) and reads the same settings.
 */
export interface ReminderSettings {
  enabled: boolean;
  /** The daily reminder, `HH:MM` local. */
  time: TimeStr;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = { enabled: true, time: '21:30' };

export function parseReminderSettings(raw: unknown): ReminderSettings {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_REMINDER_SETTINGS.enabled,
    time: isTimeStr(value.time) ? value.time : DEFAULT_REMINDER_SETTINGS.time,
  };
}

/**
 * Habits a reminder can be about today: live, active, already started, and
 * checked by hand today. Next-day habits are confirmed tomorrow, and the
 * 早睡 habit follows sleep records, so neither nags tonight.
 */
export function remindable(habit: Habit, today: DateStr): boolean {
  return (
    habit.deletedAt === null &&
    habit.archivedAt === null &&
    habit.startDate <= today &&
    !habit.nextDayConfirm &&
    habit.autoCheck !== 'sleep'
  );
}

export type Reminder = { id: string; kind: 'daily'; count: number } | { id: string; kind: 'habit'; habit: Habit };

export interface ReminderInput {
  settings: ReminderSettings;
  habits: readonly Habit[];
  /** Habits checked today. */
  doneToday: ReadonlySet<string>;
  today: DateStr;
  /** Local wall-clock time now, `HH:MM`. */
  now: TimeStr;
  /** Reminder ids already shown on this device. */
  shown: ReadonlySet<string>;
}

/**
 * Reminders that are due and not shown yet. Once its time has passed, a
 * reminder stays due for the rest of the day, so opening the app later
 * still brings it up once.
 */
export function dueReminders({ settings, habits, doneToday, today, now, shown }: ReminderInput): Reminder[] {
  if (!settings.enabled) return [];
  const open = habits.filter((h) => remindable(h, today) && !doneToday.has(h.id));
  const due: Reminder[] = [];
  for (const habit of open) {
    const id = `habit:${habit.id}:${today}`;
    if (habit.reminder !== null && habit.reminder <= now && !shown.has(id)) due.push({ id, kind: 'habit', habit });
  }
  const dailyId = `daily:${today}`;
  if (open.length > 0 && settings.time <= now && !shown.has(dailyId)) due.push({ id: dailyId, kind: 'daily', count: open.length });
  return due;
}
