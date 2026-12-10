import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, eachDay } from '../lib/dates';
import { completionId } from './completionsRepo';
import { MeowmentumDB } from './db';
import { loadWallet, walletTables } from './economyRepo';
import { createHabit, deleteHabit } from './habitsRepo';
import { claimNewMilestones, loadMilestones, milestoneTables, MILESTONES_SEEN_KEY } from './milestonesRepo';

const TODAY = '2026-12-09';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

async function habitDoneFor(days: number) {
  const habit = await createHabit(db, { name: 'Water', color: 'aqua', startDate: addDays(TODAY, -(days - 1)), nextDayConfirm: false, pinned: false }, TODAY);
  await db.completions.bulkPut(
    eachDay(habit.startDate, TODAY).map((date) => ({
      id: completionId(habit.id, date),
      habitId: habit.id,
      date,
      source: 'on-time' as const,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    })),
  );
  return habit;
}

const milestones = () => db.transaction('r', milestoneTables(db), () => loadMilestones(db));
const wallet = () => db.transaction('r', walletTables(db), () => loadWallet(db));

describe('milestones in the database', () => {
  it('derives reached milestones and pays them into the wallet', async () => {
    const habit = await habitDoneFor(7);
    expect((await milestones()).map((m) => m.id)).toEqual([`habit:${habit.id}:7`]);
    // Seven checks at +2, and the 7-day milestone at +14.
    expect((await wallet()).fish).toBe(7 * 2 + 14);
  });

  it('takes a deleted habit’s milestones and their fish with it', async () => {
    const habit = await habitDoneFor(7);
    await deleteHabit(db, habit.id);
    expect(await milestones()).toEqual([]);
    expect((await wallet()).fish).toBe(0);
  });
});

describe('claimNewMilestones', () => {
  it('quietly marks what was already reached on the first call', async () => {
    expect(await claimNewMilestones(db, ['checkin:7', 'focus:10'], 5)).toEqual([]);
    expect(await db.kv.get(MILESTONES_SEEN_KEY)).toEqual({ key: MILESTONES_SEEN_KEY, value: ['checkin:7', 'focus:10'], updatedAt: 5 });
  });

  it('returns each new milestone once', async () => {
    await claimNewMilestones(db, ['checkin:7']);
    expect(await claimNewMilestones(db, ['checkin:7', 'checkin:21', 'focus:10'])).toEqual(['checkin:21', 'focus:10']);
    // A second tab noticing the same milestones gets nothing.
    expect(await claimNewMilestones(db, ['checkin:7', 'checkin:21', 'focus:10'])).toEqual([]);
  });

  it('does not celebrate again after a milestone is lost and reached again', async () => {
    await claimNewMilestones(db, []);
    expect(await claimNewMilestones(db, ['habit:a:7'])).toEqual(['habit:a:7']);
    expect(await claimNewMilestones(db, [])).toEqual([]);
    expect(await claimNewMilestones(db, ['habit:a:7'])).toEqual([]);
  });

  it('starts over quietly when the stored marker is malformed', async () => {
    await db.kv.put({ key: MILESTONES_SEEN_KEY, value: 'oops', updatedAt: 1 });
    expect(await claimNewMilestones(db, ['checkin:7'])).toEqual([]);
    expect(await claimNewMilestones(db, ['checkin:7', 'checkin:21'])).toEqual(['checkin:21']);
  });
});
