import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MeowmentumDB } from './db';
import { createHabit, deleteHabit, updateHabit, type HabitInput } from './habitsRepo';
import { claimNewMilestones, MILESTONES_SEEN_KEY } from './milestonesRepo';
import { FakeCloud } from '../test/fakeCloud';
import { changedRows, replaceWithCloud, syncOnce, type SyncCursor } from './sync';
import { addIdea } from './plannerRepo';
import { FULL_PUSH_EVERY_MS, SYNC_TABLES_KEY } from '../domain/sync';

const TODAY = '2026-12-22';
const water: HabitInput = { name: 'Water', color: 'aqua', startDate: TODAY, nextDayConfirm: false, pinned: false };

const fresh = (): SyncCursor => ({ storeId: 'u1', lastRev: 0, pushedAt: null });
let dbs: MeowmentumDB[] = [];
const device = async () => {
  const db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
  dbs.push(db);
  return db;
};

let cloud: FakeCloud;
beforeEach(() => {
  cloud = new FakeCloud();
});
afterEach(async () => {
  await Promise.all(dbs.map((db) => db.delete()));
  dbs = [];
});

describe('syncOnce', () => {
  it('carries a habit from one device to another', async () => {
    const pc = await device();
    const phone = await device();
    const habit = await createHabit(pc, water, TODAY, 1000);
    await syncOnce(pc, cloud, fresh(), () => 2000);
    await syncOnce(phone, cloud, fresh(), () => 2000);
    expect(await phone.habits.get(habit.id)).toEqual(habit);
  });

  it('the later edit wins, deletes travel as tombstones', async () => {
    const pc = await device();
    const phone = await device();
    const habit = await createHabit(pc, water, TODAY, 1000);
    let pcCursor = await syncOnce(pc, cloud, fresh(), () => 2000);
    let phoneCursor = await syncOnce(phone, cloud, fresh(), () => 2000);

    await updateHabit(phone, habit.id, { ...water, name: 'Water (phone)' }, TODAY, 3000);
    await updateHabit(pc, habit.id, { ...water, name: 'Water (pc, later)' }, TODAY, 4000);
    phoneCursor = await syncOnce(phone, cloud, phoneCursor, () => 5000);
    pcCursor = await syncOnce(pc, cloud, pcCursor, () => 5000);
    phoneCursor = await syncOnce(phone, cloud, phoneCursor, () => 6000);
    expect((await phone.habits.get(habit.id))?.name).toBe('Water (pc, later)');
    expect((await pc.habits.get(habit.id))?.name).toBe('Water (pc, later)');

    await deleteHabit(phone, habit.id, 7000);
    await syncOnce(phone, cloud, phoneCursor, () => 8000);
    await syncOnce(pc, cloud, pcCursor, () => 8000);
    expect((await pc.habits.get(habit.id))?.deletedAt).toBe(7000);
  });

  it('pushes only what changed since the last push', async () => {
    const pc = await device();
    await createHabit(pc, water, TODAY, 1000);
    const cursor = await syncOnce(pc, cloud, fresh(), () => 100_000);
    expect(await changedRows(pc, cursor.pushedAt)).toEqual([]);
    await createHabit(pc, { ...water, name: 'Read' }, TODAY, 100_500);
    expect((await changedRows(pc, cursor.pushedAt)).map((r) => (r.data as { name: string }).name)).toEqual(['Read']);
  });

  it('syncs settings (kv) and merges seen milestones', async () => {
    const pc = await device();
    const phone = await device();
    await claimNewMilestones(pc, ['checkin:7'], 1000);
    await claimNewMilestones(phone, ['streak:7'], 2000);
    const pcCursor = await syncOnce(pc, cloud, fresh(), () => 3000);
    await syncOnce(phone, cloud, fresh(), () => 4000);
    await syncOnce(pc, cloud, pcCursor, () => 5000);
    const seen = async (db: MeowmentumDB) => ((await db.kv.get(MILESTONES_SEEN_KEY))?.value as string[]).sort();
    expect(await seen(phone)).toEqual(['checkin:7', 'streak:7']);
    expect(await seen(pc)).toEqual(['checkin:7', 'streak:7']);
  });

  it('skips cloud rows that do not look like rows', async () => {
    const phone = await device();
    cloud.rows.set('habits/x', { tbl: 'habits', id: 'x', data: { id: 'y', updatedAt: 1 }, updated_at: 1, rev: ++cloud.rev });
    cloud.rows.set('nope/x', { tbl: 'nope' as never, id: 'x', data: { id: 'x', updatedAt: 1 }, updated_at: 1, rev: ++cloud.rev });
    const cursor = await syncOnce(phone, cloud, fresh());
    expect(await phone.habits.count()).toBe(0);
    expect(cursor.lastRev).toBe(2);
  });
});

describe('updates', () => {
  it('a device that skipped a table it did not know yet pulls it after updating', async () => {
    const pc = await device();
    const phone = await device();
    const idea = await addIdea(pc, 'Tidy the desk', 1000);
    await syncOnce(pc, cloud, fresh(), () => 2000);
    // The phone, on an older version, already pulled past the idea's rev without keeping it.
    const olderCursor: SyncCursor = { storeId: 'u1', lastRev: cloud.rev, pushedAt: 2000, tables: 'habits,completions,kv', fullPushAt: 2000 };
    const cursor = await syncOnce(phone, cloud, olderCursor, () => 3000);
    expect(await phone.planIdeas.get(idea.id)).toEqual(idea);
    expect(cursor.tables).toBe(SYNC_TABLES_KEY);
  });

  it('keeps the pull position when the table list is the same', async () => {
    const phone = await device();
    cloud.rows.set('habits/x', { tbl: 'habits', id: 'x', data: { id: 'x', updatedAt: 1 }, updated_at: 1, rev: ++cloud.rev });
    const cursor = await syncOnce(phone, cloud, { storeId: 'u1', lastRev: 1, pushedAt: 5, tables: SYNC_TABLES_KEY, fullPushAt: 5 }, () => 10);
    expect(await phone.habits.count()).toBe(0);
    expect(cursor.lastRev).toBe(1);
  });

  it('fills in new fields on rows from an older device', async () => {
    const phone = await device();
    const old = { id: 't1', date: TODAY, title: 'Essay', start: '09:00', minutes: 60, doneAt: null, doneOn: null, droppedAt: null, createdAt: 1, updatedAt: 1, deletedAt: null };
    cloud.rows.set('planTasks/t1', { tbl: 'planTasks', id: 't1', data: old, updated_at: 1, rev: ++cloud.rev });
    await syncOnce(phone, cloud, fresh(), () => 10);
    expect(await phone.planTasks.get('t1')).toEqual({ ...old, kind: 'task', firstStep: '', startedAt: null });
  });
});

describe('full push', () => {
  it('once a day offers every row again, so an edit hidden by a clock that went back still reaches the cloud', async () => {
    const pc = await device();
    const t0 = 10 * FULL_PUSH_EVERY_MS;
    let cursor = await syncOnce(pc, cloud, fresh(), () => t0);
    // The clock was wrong: this edit is dated an hour before the last push.
    const habit = await createHabit(pc, water, TODAY, t0 - 3_600_000);
    cursor = await syncOnce(pc, cloud, cursor, () => t0 + 60_000);
    expect(cloud.rows.has(`habits/${habit.id}`)).toBe(false);
    cursor = await syncOnce(pc, cloud, cursor, () => t0 + FULL_PUSH_EVERY_MS);
    expect(cloud.rows.has(`habits/${habit.id}`)).toBe(true);
    expect(cursor.fullPushAt).toBe(t0 + FULL_PUSH_EVERY_MS);
  });
});

describe('replaceWithCloud', () => {
  it('drops this device’s own data and takes the cloud’s, pushing nothing', async () => {
    const pc = await device();
    const phone = await device();
    const real = await createHabit(pc, water, TODAY, 1000);
    await syncOnce(pc, cloud, fresh(), () => 2000);
    const test = await createHabit(phone, { ...water, name: 'Test' }, TODAY, 1500);
    await replaceWithCloud(phone, cloud, 'u1', () => 3000);
    expect((await phone.habits.toArray()).map((h) => h.id)).toEqual([real.id]);
    expect(cloud.rows.has(`habits/${test.id}`)).toBe(false);
  });
});
