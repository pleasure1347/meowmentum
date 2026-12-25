import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MeowmentumDB } from './db';
import { createHabit, deleteHabit, updateHabit, type HabitInput } from './habitsRepo';
import { claimNewMilestones, MILESTONES_SEEN_KEY } from './milestonesRepo';
import { FakeCloud } from '../test/fakeCloud';
import { changedRows, replaceWithCloud, syncOnce, type SyncCursor } from './sync';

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
