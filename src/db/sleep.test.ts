import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../domain/errors';
import type { SleepInput } from '../domain/sleep';
import { completionId } from './completionsRepo';
import { MeowmentumDB } from './db';
import { loadWallet } from './economyRepo';
import { archiveHabit, createHabit, deleteHabit } from './habitsRepo';
import { createSleepHabit, deleteSleep, loadSleepGoal, saveSleep, saveSleepGoal } from './sleepRepo';

const TODAY = '2026-12-10';
const LAST_NIGHT = '2026-12-09';
const NAME = '早睡';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

const night = (n: string, bedtime = '00:20', wake = '07:50', patch: Partial<SleepInput> = {}): SleepInput => ({
  night: n,
  bedtime,
  wake,
  quality: 4,
  note: '',
  ...patch,
});
const save = (input: SleepInput, today = TODAY) => saveSleep(db, input, today, NAME);
const sleepHabits = async () => (await db.habits.toArray()).filter((h) => h.autoCheck === 'sleep');
const liveCompletion = async (habitId: string, date: string) => {
  const c = await db.completions.get(completionId(habitId, date));
  return c && c.deletedAt === null ? c : null;
};

describe('saveSleep', () => {
  it('pays +2 for last night, +2 more for its 早睡 check, and creates the habit once', async () => {
    const first = await save(night(LAST_NIGHT));
    expect(first.earned).toBe(4);
    expect(first.early).toBe(true);
    expect(first.habitCreated).toMatchObject({ name: NAME, autoCheck: 'sleep', nextDayConfirm: true, startDate: LAST_NIGHT });
    const habitId = first.habitCreated?.id ?? '';
    expect(await liveCompletion(habitId, LAST_NIGHT)).toMatchObject({ source: 'next-day' });
    // +2 for the record, +2 for the checked 早睡 habit.
    expect((await loadWallet(db)).fish).toBe(4);

    const second = await save(night('2026-12-08', '23:40', '07:00'));
    expect(second.habitCreated).toBeNull();
    expect(await sleepHabits()).toHaveLength(1);
  });

  it('leaves a late night unchecked and re-judges on every edit', async () => {
    const late = await save(night(LAST_NIGHT, '01:10', '08:40'));
    expect(late.earned).toBe(2);
    const id = late.habitCreated?.id ?? '';
    expect(await liveCompletion(id, LAST_NIGHT)).toBeNull();

    const edited = await save(night(LAST_NIGHT, '00:10', '08:00'));
    // The edit keeps the record's original +2 (no second one); the 早睡 check it adds pays.
    expect(edited.earned).toBe(2);
    expect(edited.record.source).toBe('on-time');
    expect(await liveCompletion(id, LAST_NIGHT)).not.toBeNull();

    expect((await save(night(LAST_NIGHT, '00:45', '08:00'))).earned).toBe(0);
    expect(await liveCompletion(id, LAST_NIGHT)).toBeNull();
    expect((await loadWallet(db)).fish).toBe(2);
  });

  it('records older nights for free: no fish (not even for the check), no card, a hollow check, an earlier start', async () => {
    const { habitCreated } = await save(night(LAST_NIGHT));
    const older = await save(night('2026-12-05', '23:30', '07:30'));
    expect(older.earned).toBe(0);
    expect(older.record.source).toBe('backfill');
    const id = habitCreated?.id ?? '';
    expect(await liveCompletion(id, '2026-12-05')).toMatchObject({ source: 'backfill' });
    expect((await db.habits.get(id))?.startDate).toBe('2026-12-05');
    expect(await db.ledger.count()).toBe(0);
    // Last night: +2 for the record, +2 for its early-night check. The older night's check pays nothing.
    expect(await loadWallet(db)).toEqual({ fish: 2 + 2, clovers: 0, cards: 0 });
  });

  it('refuses tonight, the future and broken input', async () => {
    const code = async (input: SleepInput) => {
      try {
        await save(input);
        return null;
      } catch (e) {
        return e instanceof DomainError ? e.code : 'other';
      }
    };
    expect(await code(night(TODAY))).toBe('sleep-night');
    expect(await code(night(LAST_NIGHT, '07:00', '07:00'))).toBe('sleep-zero');
    expect(await code(night(LAST_NIGHT, '00:20', '07:50', { quality: 9 }))).toBe('sleep-quality');
    expect(await db.sleep.count()).toBe(0);
    expect(await db.habits.count()).toBe(0);
  });

  it('uses the saved goal for new judgments only', async () => {
    expect(await loadSleepGoal(db)).toEqual({ bedtime: '00:30', minutes: 480 });
    const { habitCreated } = await save(night('2026-12-08', '00:20', '07:50'));
    await saveSleepGoal(db, { bedtime: '23:00', minutes: 450 });
    expect(await loadSleepGoal(db)).toEqual({ bedtime: '23:00', minutes: 450 });
    const late = await save(night(LAST_NIGHT, '23:30', '07:00'));
    expect(late.early).toBe(false);
    const id = habitCreated?.id ?? '';
    expect(await liveCompletion(id, '2026-12-08')).not.toBeNull(); // judged earlier, not re-judged
    await expect(saveSleepGoal(db, { bedtime: '23:00', minutes: 30 })).rejects.toThrow(DomainError);
  });
});

describe('deleteSleep', () => {
  it('withdraws the +2 and the 早睡 check; recording again the same day pays again', async () => {
    const { habitCreated } = await save(night(LAST_NIGHT));
    await deleteSleep(db, LAST_NIGHT, TODAY);
    expect(await liveCompletion(habitCreated?.id ?? '', LAST_NIGHT)).toBeNull();
    expect((await loadWallet(db)).fish).toBe(0);
    expect((await save(night(LAST_NIGHT))).earned).toBe(4);
    expect((await loadWallet(db)).fish).toBe(4);
  });

  it('re-recording a deleted night later is a backfill', async () => {
    await save(night(LAST_NIGHT));
    await deleteSleep(db, LAST_NIGHT, TODAY);
    const later = await save(night(LAST_NIGHT), '2026-12-11');
    expect(later.record.source).toBe('backfill');
    expect(later.earned).toBe(0);
  });
});

describe('the 早睡 habit', () => {
  it('is not re-created after the user deletes it, but Settings can rebuild it from the records', async () => {
    const { habitCreated } = await save(night('2026-12-07', '23:50', '07:30'));
    await deleteHabit(db, habitCreated?.id ?? '');
    const after = await save(night('2026-12-08', '01:30', '09:00'));
    expect(after.habitCreated).toBeNull();
    expect(after.early).toBeNull();
    expect((await sleepHabits()).filter((h) => h.deletedAt === null)).toHaveLength(0);

    const rebuilt = await createSleepHabit(db, NAME, TODAY);
    expect(rebuilt.startDate).toBe('2026-12-07');
    expect(await liveCompletion(rebuilt.id, '2026-12-07')).not.toBeNull();
    expect(await liveCompletion(rebuilt.id, '2026-12-08')).toBeNull();
    expect((await createSleepHabit(db, NAME, TODAY)).id).toBe(rebuilt.id);
    // Rebuilding marks past nights but pays nothing for them.
    expect((await loadWallet(db)).fish).toBe(0);
  });

  it('stops checking while archived', async () => {
    const { habitCreated } = await save(night('2026-12-07'));
    await archiveHabit(db, habitCreated?.id ?? '');
    const result = await save(night(LAST_NIGHT));
    expect(result.early).toBeNull();
    expect(await liveCompletion(habitCreated?.id ?? '', LAST_NIGHT)).toBeNull();
  });

  it('sits at the end of the list in an unused color', async () => {
    await createHabit(db, { name: 'Water', color: 'violet', startDate: '2026-12-01', nextDayConfirm: false, pinned: false }, TODAY);
    const { habitCreated } = await save(night(LAST_NIGHT));
    expect(habitCreated?.order).toBe(1);
    expect(habitCreated?.color).not.toBe('violet');
  });
});

describe('upgrading a phase 3 database', () => {
  it('keeps every habit and marks them as ordinary', async () => {
    const name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores({ habits: 'id, order, updatedAt', completions: 'id, habitId, date, updatedAt', kv: 'key' });
    old.version(2).stores({ checkIns: 'id, date, updatedAt', ledger: 'id, kind, date, updatedAt' });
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
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
    old.close();

    const upgraded = new MeowmentumDB(name);
    await upgraded.open();
    expect(await upgraded.habits.toArray()).toEqual([expect.objectContaining({ id: 'h1', name: 'Reading', autoCheck: null, updatedAt: 1 })]);
    expect(await upgraded.sleep.count()).toBe(0);
    await upgraded.delete();
  });
});
