import { isDateStr, type DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import { FOCUS_GOAL_MAX, isFocusGoal } from '../domain/focus';
import { HABIT_NAME_MAX, validateHabitName } from '../domain/habitDays';
import { isTimeStr } from '../domain/sleep';
import type { HabitColor } from '../domain/habitColors';
import type { Habit } from '../domain/types';
import { isAlive, type MeowmentumDB } from './db';
import { syncFocusHabits } from './focusRepo';

export interface HabitInput {
  name: string;
  color: HabitColor;
  startDate: DateStr;
  nextDayConfirm: boolean;
  pinned: boolean;
  /** Pomodoros a day that check it automatically (SPEC §3); null or absent = checked by hand. */
  focusGoal?: number | null;
  /** Always shown as •••• (SPEC §11). Absent = keep (update) / false (create). */
  private?: boolean;
  /** Its own reminder time `HH:MM`; null = none. Absent = keep (update) / none (create). */
  reminder?: string | null;
}

function cleanReminder(reminder: string | null | undefined): string | null | undefined {
  if (reminder === undefined || reminder === null) return reminder;
  if (!isTimeStr(reminder)) throw new DomainError('reminder-time');
  return reminder;
}

function cleanName(name: string): string {
  const error = validateHabitName(name);
  if (error === 'empty') throw new DomainError('name-empty');
  if (error === 'too-long') throw new DomainError('name-too-long', { max: HABIT_NAME_MAX });
  return name.trim();
}

function checkStartDate(startDate: DateStr, today: DateStr) {
  if (!isDateStr(startDate) || startDate > today) throw new DomainError('start-invalid');
}

function cleanFocusGoal(goal: number | null | undefined): number | null {
  if (goal === null || goal === undefined) return null;
  if (!isFocusGoal(goal)) throw new DomainError('focus-goal', { max: FOCUS_GOAL_MAX });
  return goal;
}

async function liveHabits(db: MeowmentumDB): Promise<Habit[]> {
  return (await db.habits.toArray()).filter((h) => h.deletedAt === null);
}

async function unpinOthers(db: MeowmentumDB, keepId: string | null, now: number) {
  for (const h of await liveHabits(db)) {
    if (h.id !== keepId && h.pinnedAt !== null) await db.habits.update(h.id, { pinnedAt: null, updatedAt: now });
  }
}

export async function createHabit(db: MeowmentumDB, input: HabitInput, today: DateStr, now = Date.now()): Promise<Habit> {
  const name = cleanName(input.name);
  checkStartDate(input.startDate, today);
  const focusGoal = cleanFocusGoal(input.focusGoal);
  const habit = await db.transaction('rw', db.habits, async () => {
    const live = await liveHabits(db);
    const habit: Habit = {
      id: crypto.randomUUID(),
      name,
      color: input.color,
      order: live.reduce((max, h) => Math.max(max, h.order), -1) + 1,
      startDate: input.startDate,
      // A pomodoro goal is met (or not) during the day itself.
      nextDayConfirm: focusGoal === null ? input.nextDayConfirm : false,
      pinnedAt: input.pinned ? now : null,
      archivedAt: null,
      autoCheck: focusGoal === null ? null : 'focus',
      focusGoal,
      private: input.private ?? false,
      reminder: cleanReminder(input.reminder) ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    if (input.pinned) await unpinOthers(db, null, now);
    await db.habits.add(habit);
    return habit;
  });
  // Pomodoros already finished today count at once.
  if (focusGoal !== null) await syncFocusHabits(db, today, today, now);
  return habit;
}

export async function updateHabit(db: MeowmentumDB, id: string, input: HabitInput, today: DateStr, now = Date.now()) {
  const name = cleanName(input.name);
  checkStartDate(input.startDate, today);
  const focusGoal = cleanFocusGoal(input.focusGoal);
  const reminder = cleanReminder(input.reminder);
  const isFocus = await db.transaction('rw', db.habits, db.completions, async () => {
    const habit = await db.habits.get(id);
    if (!isAlive(habit)) throw new DomainError('habit-not-found');
    if (input.startDate > habit.startDate) {
      // Moving the start later must never hide days that were already recorded.
      const dates = (await db.completions.where('habitId').equals(id).toArray())
        .filter((c) => c.deletedAt === null)
        .map((c) => c.date)
        .sort();
      const earliest = dates[0];
      if (earliest !== undefined && earliest < input.startDate) {
        throw new DomainError('start-after-records', { date: earliest });
      }
    }
    if (input.pinned && habit.pinnedAt === null) await unpinOthers(db, id, now);
    const sleep = habit.autoCheck === 'sleep';
    // The 早睡 habit keeps its sleep rule; any other habit can gain or drop a pomodoro goal.
    const goal = sleep ? null : focusGoal;
    await db.habits.update(id, {
      name,
      color: input.color,
      startDate: input.startDate,
      // The 早睡 habit's day is a night, which is only known the next morning;
      // a pomodoro goal is met (or not) during the day itself.
      nextDayConfirm: sleep ? true : goal === null ? input.nextDayConfirm : false,
      pinnedAt: input.pinned ? (habit.pinnedAt ?? now) : null,
      autoCheck: sleep ? 'sleep' : goal === null ? null : 'focus',
      focusGoal: goal,
      ...(input.private === undefined ? {} : { private: input.private }),
      ...(reminder === undefined ? {} : { reminder }),
      updatedAt: now,
    });
    return goal !== null;
  });
  // A lowered (or new) goal may already be met today.
  if (isFocus) await syncFocusHabits(db, today, today, now);
}

export async function setPinned(db: MeowmentumDB, id: string, pinned: boolean, now = Date.now()) {
  await db.transaction('rw', db.habits, async () => {
    if (pinned) await unpinOthers(db, id, now);
    await db.habits.update(id, { pinnedAt: pinned ? now : null, updatedAt: now });
  });
}

/** Hide from Today but keep history; position and pin survive for restore/undo. */
export async function archiveHabit(db: MeowmentumDB, id: string, now = Date.now()) {
  await db.habits.update(id, { archivedAt: now, updatedAt: now });
}

export async function restoreHabit(db: MeowmentumDB, id: string, now = Date.now()) {
  await db.habits.update(id, { archivedAt: null, updatedAt: now });
}

/** Soft-delete the habit and all its completions (tombstones sync later). */
export async function deleteHabit(db: MeowmentumDB, id: string, now = Date.now()) {
  await db.transaction('rw', db.habits, db.completions, async () => {
    await db.habits.update(id, { deletedAt: now, pinnedAt: null, updatedAt: now });
    await db.completions
      .where('habitId')
      .equals(id)
      .filter((c) => c.deletedAt === null)
      .modify({ deletedAt: now, updatedAt: now });
  });
}

/** Persist a new list order: `ids[i]` gets order `i`. Untouched rows keep their timestamps. */
export async function reorderHabits(db: MeowmentumDB, ids: readonly string[], now = Date.now()) {
  await db.transaction('rw', db.habits, async () => {
    for (const [index, id] of ids.entries()) {
      const habit = await db.habits.get(id);
      if (habit && habit.order !== index) await db.habits.update(id, { order: index, updatedAt: now });
    }
  });
}
