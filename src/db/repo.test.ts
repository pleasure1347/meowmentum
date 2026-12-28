import 'fake-indexeddb/auto';
import { addDays } from '../lib/dates';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MeowmentumDB } from './db';
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  reorderHabits,
  restoreHabit,
  setPinned,
  updateHabit,
  type HabitInput,
} from './habitsRepo';
import { completionId, setDayDone } from './completionsRepo';
import { checkIn, loadWallet } from './economyRepo';
import { loadSleepGoal, saveSleep, saveSleepGoal } from './sleepRepo';
import { loadFocusSettings, recordFocusSession, saveFocusSettings } from './focusRepo';
import { DEFAULT_FOCUS_SETTINGS } from '../domain/focus';
import { BackupError, createBackup, parseBackup, restoreBackup } from './backup';
import { pickPinned } from '../domain/pinned';
import { DomainError } from '../domain/errors';

const TODAY = '2026-12-09';
let db: MeowmentumDB;

/** Hand out backfill cards directly (as if bought earlier). */
const grantCards = (n: number) =>
  db.ledger.put({
    id: crypto.randomUUID(),
    kind: 'card-buy',
    fish: 0,
    clovers: 0,
    cards: n,
    date: TODAY,
    ref: null,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
  });

const input = (over: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Read',
  color: 'violet',
  startDate: '2026-12-01',
  nextDayConfirm: false,
  pinned: false,
  ...over,
});

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});

afterEach(async () => {
  await db.delete();
});

describe('habits', () => {
  it('creates habits in order with trimmed names', async () => {
    const a = await createHabit(db, input({ name: '  Read  ' }), TODAY);
    const b = await createHabit(db, input({ name: 'Water' }), TODAY);
    expect(a.name).toBe('Read');
    expect([a.order, b.order]).toEqual([0, 1]);
  });

  it('rejects blank names and future start dates', async () => {
    await expect(createHabit(db, input({ name: ' ' }), TODAY)).rejects.toMatchObject({ code: 'name-empty' });
    await expect(createHabit(db, input({ startDate: '2026-12-10' }), TODAY)).rejects.toMatchObject({
      code: 'start-invalid',
    });
  });

  it('keeps exactly one pinned habit, latest pin wins', async () => {
    const a = await createHabit(db, input({ pinned: true }), TODAY, 1000);
    const b = await createHabit(db, input({ pinned: true }), TODAY, 2000);
    let all = await db.habits.toArray();
    expect(all.filter((h) => h.pinnedAt !== null).map((h) => h.id)).toEqual([b.id]);
    await setPinned(db, a.id, true, 3000);
    all = await db.habits.toArray();
    expect(pickPinned(all)?.id).toBe(a.id);
    expect(all.filter((h) => h.pinnedAt !== null)).toHaveLength(1);
  });

  it('ignores archived habits when picking the pinned one, and restores it on undo', async () => {
    const a = await createHabit(db, input({ pinned: true }), TODAY);
    await archiveHabit(db, a.id);
    expect(pickPinned(await db.habits.toArray())).toBeNull();
    await restoreHabit(db, a.id);
    expect(pickPinned(await db.habits.toArray())?.id).toBe(a.id);
  });

  it('refuses to move the start date past recorded days', async () => {
    const a = await createHabit(db, input(), TODAY);
    await grantCards(1);
    await setDayDone(db, a.id, '2026-12-03', true, TODAY);
    await expect(updateHabit(db, a.id, input({ startDate: '2026-12-05' }), TODAY)).rejects.toMatchObject({
      code: 'start-after-records',
      detail: { date: '2026-12-03' },
    });
    await updateHabit(db, a.id, input({ startDate: '2026-12-03', name: 'Read more' }), TODAY);
    expect((await db.habits.get(a.id))?.name).toBe('Read more');
  });

  it('reorders and soft-deletes with completions', async () => {
    const a = await createHabit(db, input(), TODAY);
    const b = await createHabit(db, input(), TODAY);
    await reorderHabits(db, [b.id, a.id]);
    expect((await db.habits.get(b.id))?.order).toBe(0);
    expect((await db.habits.get(a.id))?.order).toBe(1);

    await setDayDone(db, a.id, TODAY, true, TODAY);
    await deleteHabit(db, a.id, 5000);
    expect((await db.habits.get(a.id))?.deletedAt).toBe(5000);
    expect((await db.completions.get(completionId(a.id, TODAY)))?.deletedAt).toBe(5000);
  });
});

describe('setDayDone', () => {
  it('records the source by day kind', async () => {
    const h = await createHabit(db, input({ nextDayConfirm: true }), TODAY);
    await grantCards(1);
    expect(await setDayDone(db, h.id, TODAY, true, TODAY)).toBe('on-time');
    expect(await setDayDone(db, h.id, '2026-12-08', true, TODAY)).toBe('next-day');
    expect(await setDayDone(db, h.id, '2026-12-05', true, TODAY)).toBe('backfill');
  });

  it('refuses future and pre-start days', async () => {
    const h = await createHabit(db, input(), TODAY);
    await expect(setDayDone(db, h.id, '2026-12-10', true, TODAY)).rejects.toBeInstanceOf(DomainError);
    await expect(setDayDone(db, h.id, '2026-11-30', true, TODAY)).rejects.toMatchObject({ code: 'day-not-markable' });
  });

  it('is idempotent and keeps one row per habit-day through toggles', async () => {
    const h = await createHabit(db, input(), TODAY);
    await setDayDone(db, h.id, TODAY, true, TODAY, 100);
    await setDayDone(db, h.id, TODAY, true, TODAY, 200);
    await setDayDone(db, h.id, TODAY, false, TODAY, 300);
    let row = await db.completions.get(completionId(h.id, TODAY));
    expect(row).toMatchObject({ deletedAt: 300, createdAt: 100 });
    await setDayDone(db, h.id, TODAY, true, TODAY, 400);
    row = await db.completions.get(completionId(h.id, TODAY));
    expect(row).toMatchObject({ deletedAt: null, createdAt: 100, updatedAt: 400, source: 'on-time' });
    expect(await db.completions.count()).toBe(1);
  });

  it('turns a reopened past day into a backfill', async () => {
    const h = await createHabit(db, input(), '2026-12-08');
    await setDayDone(db, h.id, '2026-12-08', true, '2026-12-08');
    await setDayDone(db, h.id, '2026-12-08', false, TODAY);
    await grantCards(1);
    expect(await setDayDone(db, h.id, '2026-12-08', true, TODAY)).toBe('backfill');
  });
});

describe('backup', () => {
  it('round-trips through JSON exactly', async () => {
    const h = await createHabit(db, input({ name: 'Water' }), TODAY);
    await setDayDone(db, h.id, TODAY, true, TODAY);
    await grantCards(2);
    await checkIn(db, TODAY, () => 0);
    await saveSleepGoal(db, { bedtime: '23:30', minutes: 450 });
    await saveSleep(db, { night: addDays(TODAY, -1), bedtime: '23:10', wake: '06:40', quality: 4, note: 'ok' }, TODAY, '早睡');
    await createHabit(db, input({ name: 'Deep work', focusGoal: 1 }), TODAY);
    await saveFocusSettings(db, { ...DEFAULT_FOCUS_SETTINGS, focusMinutes: 45 });
    const start = Date.now();
    await recordFocusSession(
      db,
      { id: 'f1', date: TODAY, startedAt: start, endedAt: start + 1_500_000, durationMs: 1_500_000, focusedMs: 1_500_000, status: 'completed', createdAt: 1, updatedAt: 1, deletedAt: null },
      TODAY,
    );
    const json = JSON.parse(JSON.stringify(await createBackup(db)));
    const backup = parseBackup(json);

    const other = new MeowmentumDB(`test-${crypto.randomUUID()}`);
    await createHabit(other, input({ name: 'Old data' }), TODAY);
    await restoreBackup(other, backup);
    // Merged in: the record that was only here stays.
    expect((await other.habits.toArray()).map((x) => x.name).sort()).toEqual(['Deep work', 'Old data', 'Water', '早睡']);
    expect(await other.completions.count()).toBe(3);
    expect(await other.sleep.toArray()).toEqual(await db.sleep.toArray());
    expect(await other.focusSessions.toArray()).toEqual(await db.focusSessions.toArray());
    expect(await other.habits.toArray()).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Deep work', autoCheck: 'focus', focusGoal: 1 })]));
    expect(await loadFocusSettings(other)).toMatchObject({ focusMinutes: 45 });
    expect(await loadSleepGoal(other)).toEqual({ bedtime: '23:30', minutes: 450 });
    expect(await loadWallet(other)).toEqual(await loadWallet(db));
    await other.delete();
  });

  it('merging a backup never removes a record; each one keeps its newer copy', async () => {
    const kept = await createHabit(db, input({ name: 'Water' }), TODAY, 1000);
    const renamed = await createHabit(db, input({ name: 'Read' }), TODAY, 1000);
    const removed = await createHabit(db, input({ name: 'Run' }), TODAY, 1000);
    const backup = parseBackup(JSON.parse(JSON.stringify(await createBackup(db))));

    // After the backup: one rename, one delete, one habit lost from this device, one new.
    await updateHabit(db, renamed.id, input({ name: 'Read more' }), TODAY, 2000);
    await deleteHabit(db, removed.id, 2000);
    await db.habits.delete(kept.id);
    const added = await createHabit(db, input({ name: 'Stretch' }), TODAY, 3000);

    expect(await restoreBackup(db, backup)).toBe(1);
    const byId = async (id: string) => db.habits.get(id);
    expect(await byId(kept.id)).toEqual(kept);
    expect((await byId(renamed.id))?.name).toBe('Read more');
    expect((await byId(removed.id))?.deletedAt).toBe(2000);
    expect((await byId(added.id))?.name).toBe('Stretch');
  });

  it('rejects foreign, malformed and newer files', () => {
    expect(() => parseBackup({ app: 'other' })).toThrow(BackupError);
    expect(() =>
      parseBackup({ app: 'purrsist', schemaVersion: 1, exportedAt: 'x', data: { habits: [{ id: 1 }], completions: [] } }),
    ).toThrow(BackupError);
    const newer = () =>
      parseBackup({ app: 'purrsist', schemaVersion: 99, exportedAt: 'x', data: { habits: [], completions: [] } });
    expect(newer).toThrow(BackupError);
    expect(catchCode(newer)).toBe('newer-version');
  });
});

function catchCode(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as BackupError).code;
  }
}

describe('backup validation edge', () => {
  it('accepts a backup without the optional kv table', () => {
    const b = parseBackup({ app: 'purrsist', schemaVersion: 1, exportedAt: 'x', data: { habits: [], completions: [] } });
    expect(b.data.kv).toEqual([]);
    expect(b.data.checkIns).toEqual([]);
    expect(b.data.ledger).toEqual([]);
    expect(b.data.sleep).toEqual([]);
    expect(b.data.focusSessions).toEqual([]);
  });

  it('reads habits from before v3 as ordinary (not auto-checked) habits', () => {
    const habit = { id: 'h', name: 'Water', color: 'blue', order: 0, startDate: TODAY, nextDayConfirm: false, pinnedAt: null, archivedAt: null, createdAt: 1, updatedAt: 1, deletedAt: null };
    const b = parseBackup({ app: 'purrsist', schemaVersion: 2, exportedAt: 'x', data: { habits: [habit], completions: [] } });
    expect(b.data.habits[0]?.autoCheck).toBeNull();
    expect(b.data.habits[0]?.focusGoal).toBeNull();
    // A pomodoro-goal habit needs a goal in range; other habits carry none.
    const focus = { ...habit, autoCheck: 'focus', focusGoal: 4 };
    expect(parseBackup({ app: 'purrsist', schemaVersion: 4, exportedAt: 'x', data: { habits: [focus], completions: [] } }).data.habits[0]?.focusGoal).toBe(4);
    for (const bad of [{ ...focus, focusGoal: 0 }, { ...focus, focusGoal: null }, { ...habit, focusGoal: 2 }]) {
      expect(() => parseBackup({ app: 'purrsist', schemaVersion: 4, exportedAt: 'x', data: { habits: [bad], completions: [] } })).toThrow(BackupError);
    }
    expect(() =>
      parseBackup({ app: 'purrsist', schemaVersion: 3, exportedAt: 'x', data: { habits: [{ ...habit, autoCheck: 'focus' }], completions: [] } }),
    ).toThrow(BackupError);
  });
});
