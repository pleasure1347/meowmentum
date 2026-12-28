import { isDateStr } from '../lib/dates';
import { isHabitColor } from '../domain/habitColors';
import type { LedgerEntry } from '../domain/economy';
import { isFocusGoal, type FocusSession } from '../domain/focus';
import { isMoodLevel, isMoodTag, type JournalEntry } from '../domain/journal';
import { blockError, ideaError, isPlanKind, isWeekdays, type PlanClass, type PlanIdea, type PlanTask } from '../domain/planner';
import { isTimeStr, SLEEP_QUALITIES, type SleepRecord } from '../domain/sleep';
import type { CheckIn, Completion, Habit, KeyValue } from '../domain/types';
import { resolveIncoming, rowKey, SYNC_TABLES, withDefaults, type SyncRow, type SyncTable } from '../domain/sync';
import type { MeowmentumDB } from './db';

// The app's first name. Kept as the file format's id so older backups still import.
export const BACKUP_APP = 'purrsist';
/**
 * v2 (phase 3) adds check-ins and the ledger; v3 (phase 4) adds sleep records
 * and `habit.autoCheck`; v4 (phase 5) adds focus sessions and
 * `habit.focusGoal`; v6 (phase 11) adds mood / journal entries; v7 adds
 * their feelings (tags); v8 adds the planner (tasks and weekly classes).
 * Older files import with those empty / null.
 */
export const BACKUP_SCHEMA_VERSION = 9;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: {
    habits: Habit[];
    completions: Completion[];
    kv: KeyValue[];
    checkIns: CheckIn[];
    ledger: LedgerEntry[];
    sleep: SleepRecord[];
    focusSessions: FocusSession[];
    journal: JournalEntry[];
    planTasks: PlanTask[];
    planClasses: PlanClass[];
    planIdeas: PlanIdea[];
  };
}

export type BackupErrorCode = 'invalid' | 'newer-version';

export class BackupError extends Error {
  readonly code: BackupErrorCode;
  constructor(code: BackupErrorCode) {
    super(code);
    this.name = 'BackupError';
    this.code = code;
  }
}

/** Full snapshot, tombstones included, so a restore is exact. */
export async function createBackup(db: MeowmentumDB, now = new Date()): Promise<BackupFile> {
  const [habits, completions, kv, checkIns, ledger, sleep, focusSessions, journal, planTasks, planClasses, planIdeas] = await Promise.all([
    db.habits.toArray(),
    db.completions.toArray(),
    db.kv.toArray(),
    db.checkIns.toArray(),
    db.ledger.toArray(),
    db.sleep.toArray(),
    db.focusSessions.toArray(),
    db.journal.toArray(),
    db.planTasks.toArray(),
    db.planClasses.toArray(),
    db.planIdeas.toArray(),
  ]);
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: { habits, completions, kv, checkIns, ledger, sleep, focusSessions, journal, planTasks, planClasses, planIdeas },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v: unknown) => v === null || isNum(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function isSync(r: Obj) {
  return isNum(r.createdAt) && isNum(r.updatedAt) && isNumOrNull(r.deletedAt);
}

function isHabit(r: unknown): r is Habit {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isStr(r.name) &&
    isHabitColor(r.color) &&
    isNum(r.order) &&
    isDateStr(r.startDate) &&
    typeof r.nextDayConfirm === 'boolean' &&
    isNumOrNull(r.pinnedAt) &&
    isNumOrNull(r.archivedAt) &&
    (r.autoCheck === undefined || r.autoCheck === null || r.autoCheck === 'sleep' || r.autoCheck === 'focus') &&
    // A pomodoro-goal habit needs its goal; every other habit has none.
    (r.autoCheck === 'focus' ? isFocusGoal(r.focusGoal) : r.focusGoal === undefined || r.focusGoal === null) &&
    (r.private === undefined || typeof r.private === 'boolean') &&
    (r.reminder === undefined || r.reminder === null || isTimeStr(r.reminder)) &&
    isSync(r)
  );
}

const SOURCES = new Set(['on-time', 'next-day', 'backfill']);

function isCompletion(r: unknown): r is Completion {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isStr(r.habitId) &&
    isDateStr(r.date) &&
    isStr(r.source) &&
    SOURCES.has(r.source) &&
    isSync(r)
  );
}

function isCheckIn(r: unknown): r is CheckIn {
  return (
    isObj(r) &&
    isDateStr(r.id) &&
    r.id === r.date &&
    (r.source === 'on-time' || r.source === 'backfill') &&
    isNum(r.fish) &&
    typeof r.clover === 'boolean' &&
    isSync(r)
  );
}

const LEDGER_KINDS = new Set(['card-buy', 'card-use', 'shop-buy']);

function isLedgerEntry(r: unknown): r is LedgerEntry {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isStr(r.kind) &&
    LEDGER_KINDS.has(r.kind) &&
    isNum(r.fish) &&
    isNum(r.clovers) &&
    isNum(r.cards) &&
    isDateStr(r.date) &&
    (r.ref === null || isStr(r.ref)) &&
    isSync(r)
  );
}

function isSleepRecord(r: unknown): r is SleepRecord {
  return (
    isObj(r) &&
    isDateStr(r.id) &&
    r.id === r.night &&
    isTimeStr(r.bedtime) &&
    isTimeStr(r.wake) &&
    SLEEP_QUALITIES.includes(r.quality as SleepRecord['quality']) &&
    isStr(r.note) &&
    (r.source === 'on-time' || r.source === 'backfill') &&
    isSync(r)
  );
}

function isFocusSession(r: unknown): r is FocusSession {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isDateStr(r.date) &&
    isNum(r.startedAt) &&
    isNum(r.endedAt) &&
    r.endedAt >= r.startedAt &&
    isNum(r.durationMs) &&
    isNum(r.focusedMs) &&
    r.focusedMs >= 0 &&
    (r.status === 'completed' || r.status === 'abandoned') &&
    (r.taskId === undefined || r.taskId === null || isStr(r.taskId)) &&
    isSync(r)
  );
}

const isEntrySource = (v: unknown) => v === 'on-time' || v === 'backfill';

function isJournalEntry(r: unknown): r is JournalEntry {
  return (
    isObj(r) &&
    isDateStr(r.id) &&
    r.id === r.date &&
    (r.mood === null || isMoodLevel(r.mood)) &&
    (r.moodSource === null || isEntrySource(r.moodSource)) &&
    isStr(r.text) &&
    (r.textSource === null || isEntrySource(r.textSource)) &&
    (r.tags === undefined || (Array.isArray(r.tags) && r.tags.every(isMoodTag))) &&
    isSync(r)
  );
}

function isPlanTask(r: unknown): r is PlanTask {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isDateStr(r.date) &&
    isStr(r.title) &&
    isStr(r.start) &&
    isNum(r.minutes) &&
    blockError({ title: r.title, start: r.start, minutes: r.minutes }) === null &&
    isNumOrNull(r.doneAt) &&
    (r.doneOn === null || isDateStr(r.doneOn)) &&
    isNumOrNull(r.droppedAt) &&
    (r.kind === undefined || isPlanKind(r.kind)) &&
    (r.firstStep === undefined || isStr(r.firstStep)) &&
    (r.startedAt === undefined || isNumOrNull(r.startedAt)) &&
    isSync(r)
  );
}

function isPlanClass(r: unknown): r is PlanClass {
  return (
    isObj(r) &&
    isStr(r.id) &&
    isStr(r.title) &&
    isStr(r.start) &&
    isNum(r.minutes) &&
    blockError({ title: r.title, start: r.start, minutes: r.minutes }) === null &&
    isWeekdays(r.weekdays) &&
    isSync(r)
  );
}

function isPlanIdea(r: unknown): r is PlanIdea {
  return isObj(r) && isStr(r.id) && isStr(r.title) && ideaError(r.title, 0) === null && isSync(r);
}

function isKeyValue(r: unknown): r is KeyValue {
  return isObj(r) && isStr(r.key) && isNum(r.updatedAt) && 'value' in r;
}

/** Validate untrusted JSON (a file the user picked) before it touches the DB. */
export function parseBackup(raw: unknown): BackupFile {
  if (!isObj(raw) || raw.app !== BACKUP_APP || !isNum(raw.schemaVersion) || !isStr(raw.exportedAt)) {
    throw new BackupError('invalid');
  }
  if (raw.schemaVersion > BACKUP_SCHEMA_VERSION) throw new BackupError('newer-version');
  const data = raw.data;
  if (!isObj(data)) throw new BackupError('invalid');
  const { habits, completions, kv = [], checkIns = [], ledger = [], sleep = [], focusSessions = [], journal = [], planTasks = [], planClasses = [], planIdeas = [] } = data;
  if (
    !Array.isArray(habits) ||
    !Array.isArray(completions) ||
    !Array.isArray(kv) ||
    !Array.isArray(checkIns) ||
    !Array.isArray(ledger) ||
    !Array.isArray(sleep) ||
    !Array.isArray(focusSessions) ||
    !Array.isArray(journal) ||
    !Array.isArray(planTasks) ||
    !Array.isArray(planClasses) ||
    !Array.isArray(planIdeas) ||
    !habits.every(isHabit) ||
    !completions.every(isCompletion) ||
    !kv.every(isKeyValue) ||
    !checkIns.every(isCheckIn) ||
    !ledger.every(isLedgerEntry) ||
    !sleep.every(isSleepRecord) ||
    !focusSessions.every(isFocusSession) ||
    !journal.every(isJournalEntry) ||
    !planTasks.every(isPlanTask) ||
    !planClasses.every(isPlanClass) ||
    !planIdeas.every(isPlanIdea)
  ) {
    throw new BackupError('invalid');
  }
  // Files from older versions lack fields added since; they get the same defaults as rows from an older device.
  const fill = <T extends object>(table: SyncTable, rows: T[]): T[] => rows.map((row) => withDefaults(table, row as T & Record<string, unknown>));
  return {
    app: BACKUP_APP,
    schemaVersion: raw.schemaVersion,
    exportedAt: raw.exportedAt,
    data: {
      habits: fill('habits', habits),
      completions,
      kv,
      checkIns,
      ledger,
      sleep,
      focusSessions,
      journal: fill('journal', journal),
      planTasks: fill('planTasks', planTasks),
      planClasses,
      planIdeas,
    },
  };
}

/**
 * Merge a backup into this device (SPEC §11): each record keeps whichever copy
 * is newer, the same rule sync uses, so restoring never removes a record. A
 * record deleted after the backup was made stays deleted (its tombstone is
 * newer); one missing here comes back. Returns how many records changed.
 */
export async function restoreBackup(db: MeowmentumDB, backup: BackupFile, now = Date.now()): Promise<number> {
  const tables = SYNC_TABLES.map((name) => db.table<SyncRow, string>(name));
  let changed = 0;
  await db.transaction('rw', tables, async () => {
    for (const name of SYNC_TABLES) {
      const table = db.table<SyncRow, string>(name);
      const rows = backup.data[name] as unknown as SyncRow[];
      if (rows.length === 0) continue;
      const local = await table.bulkGet(rows.map((row) => String(rowKey(name, row))));
      const next = rows.flatMap((row, i) => resolveIncoming(name, local[i], row, now) ?? []);
      await table.bulkPut(next);
      changed += next.length;
    }
  });
  return changed;
}

export const backupFileName = (date: string) => `meowmentum-backup-${date}.json`;
