import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBackup, parseBackup } from './backup';
import { MeowmentumDB } from './db';
import { createHabit, updateHabit, type HabitInput } from './habitsRepo';

const TODAY = '2026-12-10';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

const input: HabitInput = { name: 'Water', color: 'aqua', startDate: TODAY, nextDayConfirm: false, pinned: false };

describe('private habits and reminder times', () => {
  it('start public with no reminder, unless asked', async () => {
    expect(await createHabit(db, input, TODAY)).toMatchObject({ private: false, reminder: null });
    expect(await createHabit(db, { ...input, private: true, reminder: '08:30' }, TODAY)).toMatchObject({ private: true, reminder: '08:30' });
  });

  it('change on update, and stay when the form leaves them out', async () => {
    const habit = await createHabit(db, { ...input, private: true, reminder: '21:00' }, TODAY);
    await updateHabit(db, habit.id, { ...input, name: 'Water 2' }, TODAY);
    expect(await db.habits.get(habit.id)).toMatchObject({ name: 'Water 2', private: true, reminder: '21:00' });
    await updateHabit(db, habit.id, { ...input, private: false, reminder: null }, TODAY);
    expect(await db.habits.get(habit.id)).toMatchObject({ private: false, reminder: null });
  });

  it('refuses a reminder that is not a time', async () => {
    await expect(createHabit(db, { ...input, reminder: '25:00' }, TODAY)).rejects.toMatchObject({ code: 'reminder-time' });
    await expect(createHabit(db, { ...input, reminder: '9:5' }, TODAY)).rejects.toMatchObject({ code: 'reminder-time' });
  });

  it('fills both in when an older backup comes back', async () => {
    await createHabit(db, input, TODAY);
    const file = JSON.parse(JSON.stringify(await createBackup(db)));
    file.schemaVersion = 4;
    for (const h of file.data.habits) {
      delete h.private;
      delete h.reminder;
    }
    expect(parseBackup(file).data.habits[0]).toMatchObject({ private: false, reminder: null });
    file.data.habits[0].reminder = 'soon';
    expect(() => parseBackup(file)).toThrow();
  });
});

describe('upgrading a phase 7 database', () => {
  it('makes every habit public with no reminder', async () => {
    const name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores({ habits: 'id, order, updatedAt', completions: 'id, habitId, date, updatedAt', kv: 'key' });
    old.version(2).stores({ checkIns: 'id, date, updatedAt', ledger: 'id, kind, date, updatedAt' });
    old.version(3).stores({ sleep: 'id, night, updatedAt' });
    old.version(4).stores({ focusSessions: 'id, date, updatedAt' });
    await old.open();
    await old.table('habits').add({
      id: 'h1',
      name: 'Reading',
      color: 'blue',
      order: 0,
      startDate: '2026-12-01',
      nextDayConfirm: false,
      pinnedAt: null,
      archivedAt: null,
      autoCheck: null,
      focusGoal: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
    old.close();

    const upgraded = new MeowmentumDB(name);
    await upgraded.open();
    expect(await upgraded.habits.toArray()).toEqual([expect.objectContaining({ id: 'h1', private: false, reminder: null, updatedAt: 1 })]);
    await upgraded.delete();
  });
});
