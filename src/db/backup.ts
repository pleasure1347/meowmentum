import { isDateStr } from '../lib/dates';
import { isHabitColor } from '../domain/habitColors';
import type { LedgerEntry } from '../domain/economy';
import type { CheckIn, Completion, Habit, KeyValue } from '../domain/types';
import type { PurrsistDB } from './db';

export const BACKUP_APP = 'purrsist';
/** v2 (phase 3) adds check-ins and the ledger; v1 files import with both empty. */
export const BACKUP_SCHEMA_VERSION = 2;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: { habits: Habit[]; completions: Completion[]; kv: KeyValue[]; checkIns: CheckIn[]; ledger: LedgerEntry[] };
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
export async function createBackup(db: PurrsistDB, now = new Date()): Promise<BackupFile> {
  const [habits, completions, kv, checkIns, ledger] = await Promise.all([
    db.habits.toArray(),
    db.completions.toArray(),
    db.kv.toArray(),
    db.checkIns.toArray(),
    db.ledger.toArray(),
  ]);
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: { habits, completions, kv, checkIns, ledger },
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

const LEDGER_KINDS = new Set(['card-buy', 'card-use']);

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
  const { habits, completions, kv = [], checkIns = [], ledger = [] } = data;
  if (
    !Array.isArray(habits) ||
    !Array.isArray(completions) ||
    !Array.isArray(kv) ||
    !Array.isArray(checkIns) ||
    !Array.isArray(ledger) ||
    !habits.every(isHabit) ||
    !completions.every(isCompletion) ||
    !kv.every(isKeyValue) ||
    !checkIns.every(isCheckIn) ||
    !ledger.every(isLedgerEntry)
  ) {
    throw new BackupError('invalid');
  }
  return { app: BACKUP_APP, schemaVersion: raw.schemaVersion, exportedAt: raw.exportedAt, data: { habits, completions, kv, checkIns, ledger } };
}

/** Replace everything on this device with the backup, atomically. */
export async function restoreBackup(db: PurrsistDB, backup: BackupFile) {
  await db.transaction('rw', [db.habits, db.completions, db.kv, db.checkIns, db.ledger], async () => {
    await Promise.all([db.habits.clear(), db.completions.clear(), db.kv.clear(), db.checkIns.clear(), db.ledger.clear()]);
    await db.habits.bulkPut(backup.data.habits);
    await db.completions.bulkPut(backup.data.completions);
    await db.kv.bulkPut(backup.data.kv);
    await db.checkIns.bulkPut(backup.data.checkIns);
    await db.ledger.bulkPut(backup.data.ledger);
  });
}

export const backupFileName = (date: string) => `purrsist-backup-${date}.json`;
