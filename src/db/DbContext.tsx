import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { PlanClass, PlanIdea, PlanTask } from '../domain/planner';
import type { DateStr } from '../lib/dates';
import type { Wallet } from '../domain/economy';
import type { FocusSession, FocusSettings } from '../domain/focus';
import type { JournalEntry } from '../domain/journal';
import type { Milestone } from '../domain/milestones';
import type { ReminderSettings } from '../domain/reminders';
import { sleepHabitTarget, type SleepGoal, type SleepRecord } from '../domain/sleep';
import type { CheckIn, Completion, CompletionSource, Habit } from '../domain/types';
import { loadWallet, walletTables } from './economyRepo';
import { loadFocusSettings, pomodoroCount } from './focusRepo';
import { loadMilestones, milestoneTables } from './milestonesRepo';
import { loadReminderSettings } from './remindersRepo';
import { loadShop, type ShopState } from './shopRepo';
import { loadSleepGoal } from './sleepRepo';
import type { MeowmentumDB } from './db';

const DbContext = createContext<MeowmentumDB | null>(null);

/** The active database (real or, later, demo) for everything below. */
export function DbProvider({ db, children }: { db: MeowmentumDB; children: ReactNode }) {
  return <DbContext value={db}>{children}</DbContext>;
}

export function useDb(): MeowmentumDB {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb must be used inside <DbProvider>');
  return db;
}

/** All non-deleted habits (archived included), in list order. `undefined` while loading. */
export function useHabits(): Habit[] | undefined {
  const db = useDb();
  return useLiveQuery(
    async () =>
      (await db.habits.toArray())
        .filter((h) => h.deletedAt === null)
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [db],
  );
}

/** All live completions. `undefined` while loading. */
export function useCompletions(): Completion[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.completions.toArray()).filter((c) => c.deletedAt === null), [db]);
}

export type DoneIndex = Map<string, Map<DateStr, CompletionSource>>;

/** habitId → (date → source) for fast lookups while rendering. */
export function useDoneIndex(completions: Completion[] | undefined): DoneIndex {
  return useMemo(() => {
    const index: DoneIndex = new Map();
    for (const c of completions ?? []) {
      let days = index.get(c.habitId);
      if (!days) index.set(c.habitId, (days = new Map()));
      days.set(c.date, c.source);
    }
    return index;
  }, [completions]);
}

const EMPTY_DAYS: ReadonlyMap<DateStr, CompletionSource> = new Map();

export function daysFor(index: DoneIndex, habitId: string): ReadonlyMap<DateStr, CompletionSource> {
  return index.get(habitId) ?? EMPTY_DAYS;
}

/** Fish, clovers and cards, summed live from the records. `undefined` while loading. */
export function useWallet(): Wallet | undefined {
  const db = useDb();
  return useLiveQuery(() => db.transaction('r', walletTables(db), () => loadWallet(db)), [db]);
}

/** Dates with a live check-in (on time or backfilled). `undefined` while loading. */
export function useCheckIns(): CheckIn[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.checkIns.toArray()).filter((c) => c.deletedAt === null), [db]);
}

/** Live sleep records, oldest night first. `undefined` while loading. */
export function useSleepRecords(): SleepRecord[] | undefined {
  const db = useDb();
  return useLiveQuery(
    async () => (await db.sleep.orderBy('night').toArray()).filter((r) => r.deletedAt === null),
    [db],
  );
}

/** Live mood / journal entries, oldest day first. `undefined` while loading. */
export function useJournal(): JournalEntry[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.journal.orderBy('date').toArray()).filter((e) => e.deletedAt === null), [db]);
}

/** The sleep goal (bedtime and length), defaults filled in. `undefined` while loading. */
export function useSleepGoal(): SleepGoal | undefined {
  const db = useDb();
  return useLiveQuery(() => loadSleepGoal(db), [db]);
}

/** Focus durations and the ambient switch, defaults filled in. `undefined` while loading. */
export function useFocusSettings(): FocusSettings | undefined {
  const db = useDb();
  return useLiveQuery(() => loadFocusSettings(db), [db]);
}

/** Live focus sessions (finished and given up), oldest first. `undefined` while loading. */
export function useFocusSessions(): FocusSession[] | undefined {
  const db = useDb();
  return useLiveQuery(
    async () => (await db.focusSessions.toArray()).filter((s) => s.deletedAt === null).sort((a, b) => a.startedAt - b.startedAt),
    [db],
  );
}

/** Pomodoros finished on `date`. `undefined` while loading. */
export function usePomodoroCount(date: DateStr): number | undefined {
  const db = useDb();
  return useLiveQuery(() => pomodoroCount(db, date), [db, date]);
}

/** Whether a sleep save marks the 早睡 habit (it exists, or the first record makes it). `undefined` while loading. */
export function useSleepHabitChecked(): boolean | undefined {
  const db = useDb();
  return useLiveQuery(async () => sleepHabitTarget(await db.habits.toArray()) !== null, [db]);
}

/** Every milestone reached so far, oldest first (SPEC §9). `undefined` while loading. */
export function useReminderSettings(): ReminderSettings | undefined {
  const db = useDb();
  return useLiveQuery(() => loadReminderSettings(db), [db]);
}

/** What is owned from the shop and what the companion wears (SPEC §4 商店). */
export function useShop(): ShopState | undefined {
  const db = useDb();
  return useLiveQuery(() => loadShop(db), [db]);
}

export function useMilestones(): Milestone[] | undefined {
  const db = useDb();
  return useLiveQuery(() => db.transaction('r', milestoneTables(db), () => loadMilestones(db)), [db]);
}

/** Planner tasks, deleted ones left out (dropped ones kept: they count for the week). */
export function usePlanTasks(): PlanTask[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.planTasks.toArray()).filter((t) => t.deletedAt === null), [db]);
}

/** Weekly fixed blocks (classes), deleted ones left out. */
/** The not-yet-timed list, oldest first. */
export function usePlanIdeas(): PlanIdea[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.planIdeas.toArray()).filter((i) => i.deletedAt === null).sort((a, b) => a.createdAt - b.createdAt), [db]);
}

export function usePlanClasses(): PlanClass[] | undefined {
  const db = useDb();
  return useLiveQuery(async () => (await db.planClasses.toArray()).filter((c) => c.deletedAt === null), [db]);
}
