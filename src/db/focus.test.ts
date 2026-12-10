import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../domain/errors';
import { DEFAULT_FOCUS_SETTINGS, type FocusSession } from '../domain/focus';
import { completionId } from './completionsRepo';
import { MeowmentumDB } from './db';
import { loadWallet } from './economyRepo';
import { loadFocusSettings, recordFocusSession, saveFocusSettings, syncFocusHabits, updateFocusSettings } from './focusRepo';
import { archiveHabit, createHabit, updateHabit, type HabitInput } from './habitsRepo';

const TODAY = '2026-12-09';
const MIN = 60_000;
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

let seq = 0;
function pomodoro(date = TODAY, status: FocusSession['status'] = 'completed'): FocusSession {
  const startedAt = new Date(2026, 11, Number(date.slice(8)), 9, seq++).getTime();
  return {
    id: `s${seq}`,
    date,
    startedAt,
    endedAt: startedAt + 25 * MIN,
    durationMs: 25 * MIN,
    focusedMs: status === 'completed' ? 25 * MIN : 10 * MIN,
    status,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  };
}

const habitInput = (patch: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Deep work',
  color: 'violet',
  startDate: '2026-12-01',
  nextDayConfirm: false,
  pinned: false,
  ...patch,
});

const liveCompletion = async (habitId: string, date = TODAY) => {
  const c = await db.completions.get(completionId(habitId, date));
  return c && c.deletedAt === null ? c : null;
};

describe('focus settings', () => {
  it('defaults until saved, and refuses values out of range', async () => {
    expect(await loadFocusSettings(db)).toEqual(DEFAULT_FOCUS_SETTINGS);
    const mine = { ...DEFAULT_FOCUS_SETTINGS, focusMinutes: 50, longBreakEvery: 3, autoAmbient: false };
    await saveFocusSettings(db, mine);
    expect(await loadFocusSettings(db)).toEqual(mine);
    await expect(saveFocusSettings(db, { ...mine, shortBreakMinutes: 0 })).rejects.toThrow(DomainError);
    expect(await loadFocusSettings(db)).toEqual(mine);
  });
});

describe('recordFocusSession', () => {
  it('pays +3 per finished pomodoro, once, and nothing for giving up', async () => {
    const done = pomodoro();
    expect((await recordFocusSession(db, done, TODAY)).recorded).toBe(true);
    // A second tab finishing the same pomodoro writes nothing more.
    expect((await recordFocusSession(db, { ...done, updatedAt: 9 }, TODAY)).recorded).toBe(false);
    await recordFocusSession(db, pomodoro(TODAY, 'abandoned'), TODAY);
    expect(await db.focusSessions.count()).toBe(2);
    expect((await loadWallet(db)).fish).toBe(3);
  });
});

describe('pomodoro goals', () => {
  it('checks the habit when the day reaches its goal, and pays +2 for the check', async () => {
    const habit = await createHabit(db, habitInput({ focusGoal: 2, nextDayConfirm: true }), TODAY);
    expect(habit).toMatchObject({ autoCheck: 'focus', focusGoal: 2, nextDayConfirm: false });

    expect((await recordFocusSession(db, pomodoro(), TODAY)).habitsChecked).toEqual([]);
    expect(await liveCompletion(habit.id)).toBeNull();
    const second = await recordFocusSession(db, pomodoro(), TODAY);
    expect(second.habitsChecked.map((h) => h.id)).toEqual([habit.id]);
    expect(await liveCompletion(habit.id)).toMatchObject({ source: 'on-time' });
    // Two pomodoros (+3 each) and the check (+2).
    expect((await loadWallet(db)).fish).toBe(8);
    // More pomodoros change nothing.
    expect((await recordFocusSession(db, pomodoro(), TODAY)).habitsChecked).toEqual([]);
  });

  it('counts only finished pomodoros of that day', async () => {
    const habit = await createHabit(db, habitInput({ focusGoal: 1 }), TODAY);
    await recordFocusSession(db, pomodoro(TODAY, 'abandoned'), TODAY);
    await recordFocusSession(db, pomodoro('2026-12-08'), TODAY);
    expect(await liveCompletion(habit.id)).toBeNull();
    // Yesterday's pomodoro checked yesterday, as a closed (hollow) day that pays nothing.
    expect(await liveCompletion(habit.id, '2026-12-08')).toMatchObject({ source: 'backfill' });
    expect((await loadWallet(db)).fish).toBe(3);
  });

  it('leaves archived habits and days before the start alone', async () => {
    const archived = await createHabit(db, habitInput({ focusGoal: 1 }), TODAY);
    await archiveHabit(db, archived.id);
    const later = await createHabit(db, habitInput({ focusGoal: 1, startDate: TODAY }), TODAY);
    await recordFocusSession(db, pomodoro('2026-12-08'), TODAY);
    expect(await liveCompletion(archived.id, '2026-12-08')).toBeNull();
    expect(await liveCompletion(later.id, '2026-12-08')).toBeNull();
  });

  it('counts pomodoros already done when a goal is set, and never takes a check back', async () => {
    await recordFocusSession(db, pomodoro(), TODAY);
    await recordFocusSession(db, pomodoro(), TODAY);
    const habit = await createHabit(db, habitInput(), TODAY);
    expect(habit).toMatchObject({ autoCheck: null, focusGoal: null });

    await updateHabit(db, habit.id, habitInput({ focusGoal: 3 }), TODAY);
    expect(await liveCompletion(habit.id)).toBeNull();
    await updateHabit(db, habit.id, habitInput({ focusGoal: 2 }), TODAY);
    expect(await liveCompletion(habit.id)).not.toBeNull();
    await updateHabit(db, habit.id, habitInput({ focusGoal: 4 }), TODAY);
    expect(await liveCompletion(habit.id)).not.toBeNull();

    // Dropping the goal makes it an ordinary habit again; its history stays.
    await updateHabit(db, habit.id, habitInput({ focusGoal: null, nextDayConfirm: true }), TODAY);
    expect(await db.habits.get(habit.id)).toMatchObject({ autoCheck: null, focusGoal: null, nextDayConfirm: true });
    expect(await liveCompletion(habit.id)).not.toBeNull();
    expect(await syncFocusHabits(db, TODAY, TODAY)).toEqual([]);
  });

  it('refuses a goal out of range', async () => {
    await expect(createHabit(db, habitInput({ focusGoal: 0 }), TODAY)).rejects.toThrow(DomainError);
    await expect(createHabit(db, habitInput({ focusGoal: 13 }), TODAY)).rejects.toThrow(DomainError);
  });
});

describe('upgrading a phase 4 database', () => {
  it('gives every habit an empty pomodoro goal and adds the session table', async () => {
    const name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores({ habits: 'id, order, updatedAt', completions: 'id, habitId, date, updatedAt', kv: 'key' });
    old.version(2).stores({ checkIns: 'id, date, updatedAt', ledger: 'id, kind, date, updatedAt' });
    old.version(3).stores({ sleep: 'id, night, updatedAt' });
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
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
    old.close();

    const upgraded = new MeowmentumDB(name);
    await upgraded.open();
    expect(await upgraded.habits.toArray()).toEqual([expect.objectContaining({ id: 'h1', autoCheck: null, focusGoal: null, updatedAt: 1 })]);
    expect(await upgraded.focusSessions.count()).toBe(0);
    await upgraded.delete();
  });
});

describe('updateFocusSettings', () => {
  it('merges quick changes with the stored value instead of overwriting them', async () => {
    const fresh = new MeowmentumDB(`test-${crypto.randomUUID()}`);
    try {
      await Promise.all([updateFocusSettings(fresh, { focusMinutes: 30 }), updateFocusSettings(fresh, { longBreakEvery: 3 })]);
      expect(await loadFocusSettings(fresh)).toMatchObject({ focusMinutes: 30, longBreakEvery: 3 });
    } finally {
      await fresh.delete();
    }
  });
});
