import { Dexie, type EntityTable } from 'dexie';
import type { DateStr } from '../lib/dates';
import { backupFileName, createBackup } from './backup';
import type { MeowmentumDB } from './db';

/**
 * Daily automatic backup into a folder the user picks (SPEC §11: on a
 * computer, ideally inside OneDrive), keeping the newest 30 files. Uses the
 * File System Access API (Edge / Chrome on a computer). The folder handle
 * belongs to this device only, so it lives in its own small database, never
 * in backups or sync.
 */

export const AUTO_BACKUP_KEEP = 30;
// Files written before the app was renamed (purrsist-…) count too.
const BACKUP_NAME = /^(?:meowmentum|purrsist)-backup-(\d{4}-\d{2}-\d{2})\.json$/;
const backupDate = (name: string) => BACKUP_NAME.exec(name)?.[1] ?? '';

/** Backup files to delete so only the newest `keep` remain, oldest date first. */
export function namesToPrune(names: readonly string[], keep = AUTO_BACKUP_KEEP): string[] {
  const backups = names.filter((n) => BACKUP_NAME.test(n)).sort((a, b) => backupDate(a).localeCompare(backupDate(b)));
  return backups.slice(0, Math.max(0, backups.length - keep));
}

type Permission = 'granted' | 'denied' | 'prompt';

/** The parts of a FileSystemDirectoryHandle used here (tests pass a fake). */
export interface BackupFolder {
  name: string;
  getFileHandle(name: string, options: { create: true }): Promise<{ createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }> }>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
  queryPermission?(options: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<Permission>;
}

/** Write today's backup (replacing one already made today), then prune old ones. */
export async function writeBackupTo(folder: BackupFolder, db: MeowmentumDB, today: DateStr): Promise<void> {
  const backup = await createBackup(db);
  const file = await folder.getFileHandle(backupFileName(today), { create: true });
  const out = await file.createWritable();
  await out.write(JSON.stringify(backup, null, 2));
  await out.close();
  const names: string[] = [];
  for await (const name of folder.keys()) names.push(name);
  for (const name of namesToPrune(names)) await folder.removeEntry(name);
}

export interface AutoBackupState {
  folder: BackupFolder | null;
  /** When the last automatic (or "back up now") backup was written. */
  lastAt: number | null;
  lastDate: DateStr | null;
}

class DeviceDB extends Dexie {
  declare kv: EntityTable<{ key: string; value: unknown }, 'key'>;
  constructor() {
    super('purrsist-device');
    this.version(1).stores({ kv: 'key' });
  }
}

let device: DeviceDB | null = null;
const deviceDb = () => (device ??= new DeviceDB());
const STATE_KEY = 'autoBackup';

export const autoBackupSupported = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export async function loadAutoBackup(): Promise<AutoBackupState> {
  const row = (await deviceDb().kv.get(STATE_KEY))?.value as Partial<AutoBackupState> | undefined;
  return { folder: row?.folder ?? null, lastAt: row?.lastAt ?? null, lastDate: row?.lastDate ?? null };
}

export async function saveAutoBackup(state: AutoBackupState): Promise<void> {
  await deviceDb().kv.put({ key: STATE_KEY, value: state });
}

/** Whether the app may write to the folder now: `prompt` needs a click first (browsers forget between sessions). */
export async function folderPermission(folder: BackupFolder, ask = false): Promise<Permission> {
  if (!folder.queryPermission) return 'granted';
  const now = await folder.queryPermission({ mode: 'readwrite' });
  if (now !== 'prompt' || !ask || !folder.requestPermission) return now;
  return folder.requestPermission({ mode: 'readwrite' });
}

export type AutoBackupResult = 'done' | 'skipped' | 'needs-permission' | 'no-folder';

interface StateStore {
  load(): Promise<AutoBackupState>;
  save(state: AutoBackupState): Promise<void>;
}
const deviceStore: StateStore = { load: loadAutoBackup, save: saveAutoBackup };

/**
 * Back up into the chosen folder if today's backup isn't there yet (`force`:
 * write it anyway). `ask` may show the browser's permission prompt, so only
 * pass it from a click.
 */
export async function runAutoBackup(
  db: MeowmentumDB,
  today: DateStr,
  { force = false, ask = false, store = deviceStore, now = Date.now() }: { force?: boolean; ask?: boolean; store?: StateStore; now?: number } = {},
): Promise<AutoBackupResult> {
  const state = await store.load();
  if (!state.folder) return 'no-folder';
  if (!force && state.lastDate === today) return 'skipped';
  if ((await folderPermission(state.folder, ask)) !== 'granted') return 'needs-permission';
  await writeBackupTo(state.folder, db, today);
  await store.save({ ...state, lastAt: now, lastDate: today });
  return 'done';
}
