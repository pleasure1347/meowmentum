import { Dexie, type EntityTable } from 'dexie';
import type { LedgerEntry } from '../domain/economy';
import type { FocusSession } from '../domain/focus';
import type { JournalEntry } from '../domain/journal';
import type { PlanClass, PlanIdea, PlanTask } from '../domain/planner';
import type { SleepRecord } from '../domain/sleep';
import type { CheckIn, Completion, Habit, KeyValue } from '../domain/types';

/**
 * Local-first store. Every row is sync-ready (UUID / deterministic ids,
 * updatedAt, soft deletes) for the sync Worker (src/db/sync.ts).
 * Upgrades only ever add tables or fill in new fields: no version may drop a
 * table or remove rows (src/db/upgrade.test.ts opens old databases).
 * A separate database name (e.g. a demo DB) never touches real data.
 */
export class MeowmentumDB extends Dexie {
  declare habits: EntityTable<Habit, 'id'>;
  declare completions: EntityTable<Completion, 'id'>;
  declare kv: EntityTable<KeyValue, 'key'>;
  declare checkIns: EntityTable<CheckIn, 'id'>;
  declare ledger: EntityTable<LedgerEntry, 'id'>;
  declare sleep: EntityTable<SleepRecord, 'id'>;
  declare focusSessions: EntityTable<FocusSession, 'id'>;
  declare journal: EntityTable<JournalEntry, 'id'>;
  declare planTasks: EntityTable<PlanTask, 'id'>;
  declare planClasses: EntityTable<PlanClass, 'id'>;
  declare planIdeas: EntityTable<PlanIdea, 'id'>;

  // The database keeps the app's first name, so data saved before the rename stays.
  constructor(name = 'purrsist') {
    super(name);
    this.version(1).stores({
      habits: 'id, order, updatedAt',
      completions: 'id, habitId, date, updatedAt',
      kv: 'key',
    });
    // Phase 3: daily check-ins and the spending ledger.
    this.version(2).stores({
      checkIns: 'id, date, updatedAt',
      ledger: 'id, kind, date, updatedAt',
    });
    // Phase 4: one sleep record per night; habits learn which one is the auto 早睡 habit.
    this.version(3)
      .stores({ sleep: 'id, night, updatedAt' })
      .upgrade((tx) =>
        tx
          .table('habits')
          .toCollection()
          .modify((habit: Partial<Habit>) => {
            if (habit.autoCheck === undefined) habit.autoCheck = null;
          }),
      );
    // Phase 5: finished and given-up focus sessions; habits can carry a pomodoro goal.
    this.version(4)
      .stores({ focusSessions: 'id, date, updatedAt' })
      .upgrade((tx) =>
        tx
          .table('habits')
          .toCollection()
          .modify((habit: Partial<Habit>) => {
            if (habit.focusGoal === undefined) habit.focusGoal = null;
          }),
      );
    // Phase 8: private habits and per-habit reminder times.
    this.version(5)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('habits')
          .toCollection()
          .modify((habit: Partial<Habit>) => {
            if (habit.private === undefined) habit.private = false;
            if (habit.reminder === undefined) habit.reminder = null;
          }),
      );
    // Phase 11: one mood / journal entry per day.
    this.version(6).stores({ journal: 'id, date, updatedAt' });
    // Feelings (tags) on journal entries.
    this.version(7)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('journal')
          .toCollection()
          .modify((entry: { tags?: unknown }) => {
            if (!Array.isArray(entry.tags)) entry.tags = [];
          }),
      );
    // The daily planner: one-off tasks as time blocks, and weekly fixed blocks (classes).
    this.version(8).stores({ planTasks: 'id, date, updatedAt', planClasses: 'id, updatedAt' });
    // Things to do that have no time yet (the planner's list).
    this.version(9).stores({ planIdeas: 'id, updatedAt' });
  }
}

export const isAlive = <T extends { deletedAt: number | null }>(row: T | undefined): row is T =>
  row !== undefined && row.deletedAt === null;

/**
 * A newer version of the app, open in another tab or window, wants to upgrade
 * the database. This tab closes its connection and reloads into the new
 * version, instead of staying open on a closed database where new entries
 * would fail to save. Deleting a database (the demo) is left to Dexie.
 */
export function reloadWhenUpgradedElsewhere(db: Dexie, reload: () => void = () => location.reload()) {
  db.on('versionchange', (event) => {
    if (event.newVersion === null) return undefined;
    db.close();
    reload();
    return false;
  });
}
