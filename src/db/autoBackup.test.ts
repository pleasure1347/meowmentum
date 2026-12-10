import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { namesToPrune, runAutoBackup, writeBackupTo, type AutoBackupState, type BackupFolder } from './autoBackup';
import { parseBackup } from './backup';
import { MeowmentumDB } from './db';
import { createHabit } from './habitsRepo';

const TODAY = '2026-12-10';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

/** An in-memory folder shaped like a FileSystemDirectoryHandle. */
function fakeFolder(names: string[] = []) {
  const files = new Map(names.map((n) => [n, '']));
  const folder: BackupFolder = {
    name: 'OneDrive',
    async getFileHandle(name) {
      return {
        async createWritable() {
          let text = '';
          return {
            async write(data: string) {
              text += data;
            },
            async close() {
              files.set(name, text);
            },
          };
        },
      };
    },
    async removeEntry(name) {
      files.delete(name);
    },
    async *keys() {
      yield* [...files.keys()];
    },
  };
  return { folder, files };
}

const day = (n: number) => `purrsist-backup-2026-11-${String(n).padStart(2, '0')}.json`;

describe('namesToPrune', () => {
  it('keeps the newest 30 backups and ignores other files', () => {
    const names = [...Array.from({ length: 30 }, (_, i) => day(i + 1)), 'purrsist-backup-2026-12-01.json', 'notes.txt'];
    expect(namesToPrune(names)).toEqual([day(1)]);
    expect(namesToPrune(names.slice(0, 5))).toEqual([]);
  });

  it('orders old purrsist-… and new meowmentum-… files by date', () => {
    const names = ['meowmentum-backup-2026-12-02.json', 'purrsist-backup-2026-12-01.json', 'meowmentum-backup-2026-11-30.json'];
    expect(namesToPrune(names, 2)).toEqual(['meowmentum-backup-2026-11-30.json']);
  });
});

describe('writeBackupTo', () => {
  it("writes today's backup as a restorable file and prunes the oldest", async () => {
    await createHabit(db, { name: 'Water', color: 'aqua', startDate: TODAY, nextDayConfirm: false, pinned: false }, TODAY);
    const { folder, files } = fakeFolder([...Array.from({ length: 30 }, (_, i) => day(i + 1)), 'keep-me.txt']);

    await writeBackupTo(folder, db, TODAY);

    const text = files.get(`meowmentum-backup-${TODAY}.json`);
    expect(parseBackup(JSON.parse(text!)).data.habits.map((h) => h.name)).toEqual(['Water']);
    expect(files.has(day(1))).toBe(false);
    expect(files.has(day(2))).toBe(true);
    expect(files.has('keep-me.txt')).toBe(true);
    expect([...files.keys()].filter((n) => n.includes('-backup-'))).toHaveLength(30);
  });

  it('replaces a backup already made today', async () => {
    const { folder, files } = fakeFolder();
    await writeBackupTo(folder, db, TODAY);
    await createHabit(db, { name: 'Reading', color: 'blue', startDate: TODAY, nextDayConfirm: false, pinned: false }, TODAY);
    await writeBackupTo(folder, db, TODAY);
    expect(files.size).toBe(1);
    expect(JSON.parse(files.get(`meowmentum-backup-${TODAY}.json`)!).data.habits).toHaveLength(1);
  });
});

describe('runAutoBackup', () => {
  const memoryStore = (folder: BackupFolder | null, lastDate: string | null = null) => {
    let state: AutoBackupState = { folder, lastAt: null, lastDate };
    return { load: async () => state, save: async (s: AutoBackupState) => void (state = s), get: () => state };
  };

  it('backs up once a day, and again only when forced', async () => {
    const { folder, files } = fakeFolder();
    const store = memoryStore(folder);
    expect(await runAutoBackup(db, TODAY, { store, now: 5 })).toBe('done');
    expect(store.get()).toMatchObject({ lastAt: 5, lastDate: TODAY });
    files.clear();
    expect(await runAutoBackup(db, TODAY, { store })).toBe('skipped');
    expect(files.size).toBe(0);
    expect(await runAutoBackup(db, TODAY, { store, force: true })).toBe('done');
    expect(files.size).toBe(1);
  });

  it('waits for a click when the browser forgot the permission', async () => {
    const { folder, files } = fakeFolder();
    let permission: 'granted' | 'prompt' = 'prompt';
    folder.queryPermission = async () => permission;
    folder.requestPermission = async () => (permission = 'granted');
    const store = memoryStore(folder, '2026-12-09');
    expect(await runAutoBackup(db, TODAY, { store })).toBe('needs-permission');
    expect(files.size).toBe(0);
    expect(await runAutoBackup(db, TODAY, { store, ask: true })).toBe('done');
    expect(files.size).toBe(1);
  });

  it('does nothing without a folder', async () => {
    expect(await runAutoBackup(db, TODAY, { store: memoryStore(null) })).toBe('no-folder');
  });
});
