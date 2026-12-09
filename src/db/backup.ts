import { isDateStr } from '../lib/dates';
import { isHabitColor } from '../domain/habitColors';
import type { Completion, Habit, KeyValue } from '../domain/types';
import type { PurrsistDB } from './db';

export const BACKUP_APP = 'purrsist';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: { habits: Habit[]; completions: Completion[]; kv: KeyValue[] };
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
  const [habits, completions, kv] = await Promise.all([db.habits.toArray(), db.completions.toArray(), db.kv.toArray()]);
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: { habits, completions, kv },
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
  const { habits, completions, kv = [] } = data;
  if (
    !Array.isArray(habits) ||
    !Array.isArray(completions) ||
    !Array.isArray(kv) ||
    !habits.every(isHabit) ||
    !completions.every(isCompletion) ||
    !kv.every(isKeyValue)
  ) {
    throw new BackupError('invalid');
  }
  return { app: BACKUP_APP, schemaVersion: raw.schemaVersion, exportedAt: raw.exportedAt, data: { habits, completions, kv } };
}

/** Replace everything on this device with the backup, atomically. */
export async function restoreBackup(db: PurrsistDB, backup: BackupFile) {
  await db.transaction('rw', db.habits, db.completions, db.kv, async () => {
    await Promise.all([db.habits.clear(), db.completions.clear(), db.kv.clear()]);
    await db.habits.bulkPut(backup.data.habits);
    await db.completions.bulkPut(backup.data.completions);
    await db.kv.bulkPut(backup.data.kv);
  });
}

export const backupFileName = (date: string) => `purrsist-backup-${date}.json`;
