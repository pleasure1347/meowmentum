import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeowmentumDB, reloadWhenUpgradedElsewhere } from './db';

/**
 * Updating the app must never lose a record: a database written by an older
 * version opens in this one with every row still there.
 */

const V8_STORES = {
  habits: 'id, order, updatedAt',
  completions: 'id, habitId, date, updatedAt',
  kv: 'key',
  checkIns: 'id, date, updatedAt',
  ledger: 'id, kind, date, updatedAt',
  sleep: 'id, night, updatedAt',
  focusSessions: 'id, date, updatedAt',
  journal: 'id, date, updatedAt',
  planTasks: 'id, date, updatedAt',
  planClasses: 'id, updatedAt',
};

const sync = { createdAt: 1, updatedAt: 1, deletedAt: null };
let names: string[] = [];
const newName = () => {
  const name = `upgrade-${crypto.randomUUID()}`;
  names.push(name);
  return name;
};
afterEach(async () => {
  await Promise.all(names.map((n) => Dexie.delete(n)));
  names = [];
});

describe('opening an older database', () => {
  it('a version 1 database keeps its habits, check marks and settings, with new fields filled in', async () => {
    const name = newName();
    const old = new Dexie(name);
    old.version(1).stores({ habits: 'id, order, updatedAt', completions: 'id, habitId, date, updatedAt', kv: 'key' });
    await old.table('habits').add({ id: 'h1', name: 'Water', color: 'aqua', order: 0, startDate: '2026-01-01', nextDayConfirm: false, pinnedAt: null, archivedAt: null, ...sync });
    await old.table('completions').add({ id: 'h1:2026-01-02', habitId: 'h1', date: '2026-01-02', ...sync });
    await old.table('kv').add({ key: 'sleepGoal', value: { bedtime: '23:00', minutes: 480 }, updatedAt: 1 });
    old.close();

    const db = new MeowmentumDB(name);
    expect(await db.habits.get('h1')).toMatchObject({ name: 'Water', autoCheck: null, focusGoal: null, private: false, reminder: null });
    expect(await db.completions.count()).toBe(1);
    expect(await db.kv.get('sleepGoal')).toMatchObject({ value: { bedtime: '23:00', minutes: 480 } });
    expect(await db.planIdeas.count()).toBe(0);
    db.close();
  });

  it('a version 8 database keeps every row in every table', async () => {
    const name = newName();
    const old = new Dexie(name);
    old.version(8).stores(V8_STORES);
    const rows: Record<string, object> = {
      habits: { id: 'h1', name: 'Read', order: 0, autoCheck: null, focusGoal: null, private: false, reminder: null, ...sync },
      completions: { id: 'h1:2026-12-01', habitId: 'h1', date: '2026-12-01', ...sync },
      kv: { key: 'outfit', value: { cat: 'cat-black' }, updatedAt: 1 },
      checkIns: { id: '2026-12-01', date: '2026-12-01', ...sync },
      ledger: { id: 'l1', kind: 'buy', date: '2026-12-01', ...sync },
      sleep: { id: '2026-11-30', night: '2026-11-30', ...sync },
      focusSessions: { id: 'f1', date: '2026-12-01', ...sync },
      journal: { id: '2026-12-01', date: '2026-12-01', tags: ['calm'], ...sync },
      planTasks: { id: 't1', date: '2026-12-01', kind: 'task', title: 'Essay', firstStep: '', start: '09:00', minutes: 60, startedAt: null, ...sync },
      planClasses: { id: 'c1', title: 'Stats', weekdays: [0], start: '09:00', minutes: 90, ...sync },
    };
    for (const [table, row] of Object.entries(rows)) await old.table(table).add(row);
    old.close();

    const db = new MeowmentumDB(name);
    for (const [table, row] of Object.entries(rows)) expect(await db.table(table).toArray()).toEqual([row]);
    db.close();
  });
});

describe('reloadWhenUpgradedElsewhere', () => {
  it('a tab on the old version closes and reloads, so the new version can upgrade', async () => {
    const name = newName();
    const old = new Dexie(name);
    old.version(8).stores(V8_STORES);
    await old.open();
    const reload = vi.fn();
    reloadWhenUpgradedElsewhere(old, reload);

    const db = new MeowmentumDB(name);
    await db.open();
    expect(reload).toHaveBeenCalledOnce();
    expect(old.isOpen()).toBe(false);
    expect(db.verno).toBe(9);
    db.close();
  });
});
