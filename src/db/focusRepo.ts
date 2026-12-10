import type { DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import { isFinished, isFocusSettings, parseFocusSettings, type FocusSession, type FocusSettings } from '../domain/focus';
import { classifyDay, sourceForDay } from '../domain/habitDays';
import type { Habit } from '../domain/types';
import { completionId } from './completionsRepo';
import type { MeowmentumDB } from './db';

export const FOCUS_SETTINGS_KEY = 'focusSettings';

export async function loadFocusSettings(db: MeowmentumDB): Promise<FocusSettings> {
  return parseFocusSettings((await db.kv.get(FOCUS_SETTINGS_KEY))?.value);
}

export async function saveFocusSettings(db: MeowmentumDB, settings: FocusSettings, now = Date.now()) {
  if (!isFocusSettings(settings)) throw new DomainError('focus-settings');
  await db.kv.put({ key: FOCUS_SETTINGS_KEY, value: { ...settings }, updatedAt: now });
}

/**
 * Change some settings, merged with what is stored right now (in one
 * transaction), so two quick changes in a row never overwrite each other.
 */
export async function updateFocusSettings(db: MeowmentumDB, patch: Partial<FocusSettings>, now = Date.now()) {
  await db.transaction('rw', db.kv, async () => {
    await saveFocusSettings(db, { ...(await loadFocusSettings(db)), ...patch }, now);
  });
}

/** Finished pomodoros on a day, from the database. */
export async function pomodoroCount(db: MeowmentumDB, date: DateStr): Promise<number> {
  return (await db.focusSessions.where('date').equals(date).toArray()).filter(isFinished).length;
}

/**
 * Check every live pomodoro-goal habit whose goal the day has reached
 * (SPEC §3). Only ever adds checks: a check stays even if the goal is
 * raised later. Returns the habits checked just now.
 */
export async function syncFocusHabits(db: MeowmentumDB, date: DateStr, today: DateStr, now = Date.now()): Promise<Habit[]> {
  return db.transaction('rw', [db.habits, db.completions, db.focusSessions], async () => {
    const habits = (await db.habits.toArray()).filter(
      (h) => h.deletedAt === null && h.archivedAt === null && h.autoCheck === 'focus' && h.focusGoal !== null,
    );
    if (habits.length === 0) return [];
    const count = await pomodoroCount(db, date);
    const checked: Habit[] = [];
    for (const habit of habits) {
      if (count < (habit.focusGoal ?? Infinity)) continue;
      const id = completionId(habit.id, date);
      const existing = await db.completions.get(id);
      if (existing && existing.deletedAt === null) continue;
      const source = sourceForDay(classifyDay(habit, date, today));
      if (source === null) continue;
      await db.completions.put({
        id,
        habitId: habit.id,
        date,
        source,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
      });
      checked.push(habit);
    }
    return checked;
  });
}

export interface RecordFocusResult {
  /** False when another tab or an earlier call already wrote this session. */
  recorded: boolean;
  /** Pomodoro-goal habits this session checked. */
  habitsChecked: Habit[];
}

/**
 * Store a finished or given-up focus. The id comes from the timer, so every
 * tab finishing the same pomodoro writes one row and pays once.
 */
export async function recordFocusSession(db: MeowmentumDB, session: FocusSession, today: DateStr, now = Date.now()): Promise<RecordFocusResult> {
  return db.transaction('rw', [db.focusSessions, db.habits, db.completions], async () => {
    if (await db.focusSessions.get(session.id)) return { recorded: false, habitsChecked: [] };
    await db.focusSessions.add(session);
    const habitsChecked = isFinished(session) ? await syncFocusHabits(db, session.date, today, now) : [];
    return { recorded: true, habitsChecked };
  });
}
