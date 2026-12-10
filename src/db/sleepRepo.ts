import type { DateStr } from '../lib/dates';
import { completionEarns, HABIT_FISH } from '../domain/economy';
import { DomainError } from '../domain/errors';
import { nextHabitColor } from '../domain/habitColors';
import { classifyDay, sourceForDay } from '../domain/habitDays';
import {
  isEarlyBedtime,
  isGoalMinutes,
  isTimeStr,
  lastNight,
  parseSleepGoal,
  SLEEP_FISH,
  SLEEP_NOTE_MAX,
  sleepHabitTarget,
  sleepSourceFor,
  validateSleep,
  type SleepGoal,
  type SleepInput,
  type SleepQuality,
  type SleepRecord,
} from '../domain/sleep';
import type { Habit } from '../domain/types';
import { completionId } from './completionsRepo';
import { isAlive, type MeowmentumDB } from './db';

export const SLEEP_GOAL_KEY = 'sleepGoal';

export async function loadSleepGoal(db: MeowmentumDB): Promise<SleepGoal> {
  return parseSleepGoal((await db.kv.get(SLEEP_GOAL_KEY))?.value);
}

/** Changing the goal never re-judges past nights (SPEC 实现备注). */
export async function saveSleepGoal(db: MeowmentumDB, goal: SleepGoal, now = Date.now()) {
  if (!isTimeStr(goal.bedtime) || !isGoalMinutes(goal.minutes)) throw new DomainError('sleep-goal');
  await db.kv.put({ key: SLEEP_GOAL_KEY, value: { bedtime: goal.bedtime, minutes: goal.minutes }, updatedAt: now });
}

/** Every 早睡 habit ever made, deleted ones included, oldest first. */
async function sleepHabits(db: MeowmentumDB): Promise<Habit[]> {
  return (await db.habits.toArray()).filter((h) => h.autoCheck === 'sleep').sort((a, b) => a.createdAt - b.createdAt);
}

/** The 早睡 habit that is being checked automatically: alive and not archived. */
async function activeSleepHabit(db: MeowmentumDB): Promise<Habit | null> {
  const target = sleepHabitTarget(await db.habits.toArray());
  return target === 'create' ? null : target;
}

/** Whether the habit's mark on this night pays fish right now. */
async function checkEarns(db: MeowmentumDB, habitId: string, night: DateStr): Promise<boolean> {
  const c = await db.completions.get(completionId(habitId, night));
  return c !== undefined && completionEarns({ source: c.source, auto: true, deletedAt: c.deletedAt });
}

/**
 * Mark or clear one night on the 早睡 habit. Never spends a card: the result
 * follows the sleep record, and older nights still show as backfills
 * (hollow cells), as the user decided.
 */
async function setSleepHabitNight(db: MeowmentumDB, habit: Habit, night: DateStr, early: boolean, today: DateStr, now: number) {
  const id = completionId(habit.id, night);
  const existing = await db.completions.get(id);
  // A tombstone is still a row: keep its createdAt when the night is marked again.
  const recorded = existing !== undefined && existing.deletedAt === null;
  if (!early) {
    if (recorded) await db.completions.update(id, { deletedAt: now, updatedAt: now });
    return;
  }
  if (recorded) return;
  const source = sourceForDay(classifyDay(habit, night, today));
  if (source === null) return;
  await db.completions.put({
    id,
    habitId: habit.id,
    date: night,
    source,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    deletedAt: null,
  });
}

/**
 * Create the 早睡 habit and judge every recorded night with the current goal.
 * Runs on the first sleep record, and from Settings after the user deleted it.
 * Returns the existing one instead when there already is a live (or archived) one.
 */
export async function createSleepHabit(db: MeowmentumDB, name: string, today: DateStr, now = Date.now()): Promise<Habit> {
  return db.transaction('rw', [db.habits, db.completions, db.sleep, db.kv], async () => {
    const current = (await sleepHabits(db)).find((h) => h.deletedAt === null);
    if (current) return current;
    const live = (await db.habits.toArray()).filter((h) => h.deletedAt === null);
    const records = (await db.sleep.toArray()).filter((r) => r.deletedAt === null);
    const firstNight = records.map((r) => r.night).sort()[0];
    const habit: Habit = {
      id: crypto.randomUUID(),
      name: name.trim(),
      color: nextHabitColor(live.map((h) => h.color)),
      order: live.reduce((max, h) => Math.max(max, h.order), -1) + 1,
      startDate: firstNight ?? lastNight(today),
      nextDayConfirm: true,
      pinnedAt: null,
      archivedAt: null,
      autoCheck: 'sleep',
      focusGoal: null,
      private: false,
      reminder: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.habits.add(habit);
    const goal = await loadSleepGoal(db);
    for (const r of records) await setSleepHabitNight(db, habit, r.night, isEarlyBedtime(r.bedtime, goal.bedtime), today, now);
    return habit;
  });
}

export interface SaveSleepResult {
  record: SleepRecord;
  /**
   * Fish this save earned: +2 for a new record of last night, and +2 when it
   * newly checks the 早睡 habit for last night (older nights pay nothing).
   */
  earned: number;
  /** Set when this save created the 早睡 habit. */
  habitCreated: Habit | null;
  /** Whether the night counts as early; null when no 早睡 habit is being checked. */
  early: boolean | null;
}

/**
 * Record or edit one night. Free for any past night; a new record for last
 * night earns +2 fish (SPEC §5). The first record creates the 早睡 habit, and
 * every save re-judges that night on it.
 */
export async function saveSleep(
  db: MeowmentumDB,
  input: SleepInput,
  today: DateStr,
  habitName: string,
  now = Date.now(),
): Promise<SaveSleepResult> {
  const error = validateSleep(input, today);
  if (error) throw new DomainError(error, { max: SLEEP_NOTE_MAX });
  return db.transaction('rw', [db.sleep, db.habits, db.completions, db.kv], async () => {
    const existing = await db.sleep.get(input.night);
    const wasAlive = isAlive(existing);
    const record: SleepRecord = {
      id: input.night,
      night: input.night,
      bedtime: input.bedtime,
      wake: input.wake,
      quality: input.quality as SleepQuality,
      note: input.note.trim(),
      // An edit keeps its original reward; a new (or re-made) record is judged now.
      source: wasAlive ? existing.source : sleepSourceFor(input.night, today),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.sleep.put(record);

    const goal = await loadSleepGoal(db);
    const early = isEarlyBedtime(record.bedtime, goal.bedtime);
    let habitCreated: Habit | null = null;
    const target = sleepHabitTarget(await db.habits.toArray());
    let habit = target === 'create' ? null : target;
    const checkPaidBefore = habit ? await checkEarns(db, habit.id, input.night) : false;
    if (target === 'create') {
      // First record ever: create the habit (it judges this night too).
      habit = habitCreated = await createSleepHabit(db, habitName, today, now);
    } else if (habit) {
      // Recording an older night extends the habit back so that night counts.
      if (input.night < habit.startDate) {
        await db.habits.update(habit.id, { startDate: input.night, updatedAt: now });
        habit = { ...habit, startDate: input.night };
      }
      await setSleepHabitNight(db, habit, input.night, early, today, now);
    }
    const checkPays = !checkPaidBefore && habit !== null && (await checkEarns(db, habit.id, input.night));
    return {
      record,
      earned: (!wasAlive && record.source === 'on-time' ? SLEEP_FISH : 0) + (checkPays ? HABIT_FISH : 0),
      habitCreated,
      early: habit ? early : null,
    };
  });
}

/** Soft-delete a night; its +2 and its 早睡 check go with it. */
export async function deleteSleep(db: MeowmentumDB, night: DateStr, today: DateStr, now = Date.now()) {
  await db.transaction('rw', [db.sleep, db.habits, db.completions], async () => {
    if (!isAlive(await db.sleep.get(night))) return;
    await db.sleep.update(night, { deletedAt: now, updatedAt: now });
    const habit = await activeSleepHabit(db);
    if (habit) await setSleepHabitNight(db, habit, night, false, today, now);
  });
}
