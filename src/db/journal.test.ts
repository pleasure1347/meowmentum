import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../domain/errors';
import { createBackup, parseBackup, restoreBackup } from './backup';
import { MeowmentumDB } from './db';
import { loadWallet, walletTables } from './economyRepo';
import { deleteJournal, saveJournal, saveMood } from './journalRepo';

const TODAY = '2026-12-17';
const YESTERDAY = '2026-12-16';
const LONG = '今天去公园散步，看到很多小猫在晒太阳很开心';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

const fish = async () => (await db.transaction('r', walletTables(db), () => loadWallet(db))).fish;

describe('saveJournal', () => {
  it('pays the mood and the journal separately, each once', async () => {
    const mood = await saveMood(db, TODAY, 2, TODAY);
    expect(mood).toMatchObject({ moodEarned: 2, journalEarned: 0 });
    expect(await fish()).toBe(2);

    const text = await saveJournal(db, { date: TODAY, mood: 2, text: LONG }, TODAY);
    expect(text).toMatchObject({ moodEarned: 0, journalEarned: 3 });
    expect(await fish()).toBe(5);

    // Editing pays nothing more.
    const again = await saveJournal(db, { date: TODAY, mood: 4, text: `${LONG}。` }, TODAY);
    expect(again).toMatchObject({ moodEarned: 0, journalEarned: 0 });
    expect(await fish()).toBe(5);
  });

  it('keeps the journal when only the mood changes', async () => {
    await saveJournal(db, { date: TODAY, mood: 3, text: LONG }, TODAY);
    await saveMood(db, TODAY, 5, TODAY);
    expect(await db.journal.get(TODAY)).toMatchObject({ mood: 5, text: LONG });
  });

  it('fills in older days for free', async () => {
    const result = await saveJournal(db, { date: YESTERDAY, mood: 4, text: LONG }, TODAY);
    expect(result).toMatchObject({ moodEarned: 0, journalEarned: 0 });
    expect(await fish()).toBe(0);
  });

  it('deletes the entry when saved empty, and its fish go with it', async () => {
    await saveJournal(db, { date: TODAY, mood: 3, text: LONG }, TODAY);
    const result = await saveJournal(db, { date: TODAY, mood: null, text: '  ' }, TODAY);
    expect(result.entry).toBeNull();
    expect((await db.journal.get(TODAY))?.deletedAt).not.toBeNull();
    expect(await fish()).toBe(0);
  });

  it('deleteJournal takes the fish away', async () => {
    await saveJournal(db, { date: TODAY, mood: 3, text: LONG }, TODAY);
    await deleteJournal(db, TODAY);
    expect(await fish()).toBe(0);
    // Written again the same day: pays again (the earlier fish were taken away).
    expect(await saveJournal(db, { date: TODAY, mood: 3, text: LONG }, TODAY)).toMatchObject({ moodEarned: 2, journalEarned: 3 });
  });

  it('rejects future days', async () => {
    await expect(saveMood(db, '2026-12-18', 3, TODAY)).rejects.toBeInstanceOf(DomainError);
  });
});

describe('journal backup', () => {
  it('round-trips through a backup file', async () => {
    await saveJournal(db, { date: TODAY, mood: 3, text: LONG }, TODAY);
    const file = JSON.parse(JSON.stringify(await createBackup(db)));
    await db.journal.clear();
    await restoreBackup(db, parseBackup(file));
    expect(await db.journal.get(TODAY)).toMatchObject({ mood: 3, text: LONG, textSource: 'on-time' });
  });

  it('imports older files without entries', () => {
    expect(parseBackup({ app: 'purrsist', schemaVersion: 5, exportedAt: 'x', data: { habits: [], completions: [] } }).data.journal).toEqual([]);
  });
});

describe('feelings', () => {
  it('a day with only feelings is kept, and picking a mood keeps them', async () => {
    await saveJournal(db, { date: TODAY, mood: null, text: '', tags: ['tired'] }, TODAY);
    await saveMood(db, TODAY, 2, TODAY);
    expect(await db.journal.get(TODAY)).toMatchObject({ mood: 2, tags: ['tired'] });
  });

  it('old v6 backups without tags import with none', () => {
    const entry = { id: TODAY, date: TODAY, mood: 3, moodSource: 'on-time', text: '', textSource: null, createdAt: 1, updatedAt: 1, deletedAt: null };
    expect(parseBackup({ app: 'purrsist', schemaVersion: 6, exportedAt: 'x', data: { habits: [], completions: [], journal: [entry] } }).data.journal[0]?.tags).toEqual([]);
  });
});
