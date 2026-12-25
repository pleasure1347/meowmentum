import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../domain/errors';
import { createBackup, parseBackup, restoreBackup } from './backup';
import { MeowmentumDB } from './db';
import { loadWallet, walletTables } from './economyRepo';
import { addClass, addTask, deleteClass, dropTask, moveTask, replanFromNow, setTaskDone, startTask, updateTask } from './plannerRepo';

const TODAY = '2026-12-21'; // a Monday
const TOMORROW = '2026-12-22';
const YESTERDAY = '2026-12-20';
let db: MeowmentumDB;

beforeEach(async () => {
  db = new MeowmentumDB(`test-${crypto.randomUUID()}`);
  await db.open();
});
afterEach(async () => {
  await db.delete();
});

const fish = async () => (await db.transaction('r', walletTables(db), () => loadWallet(db))).fish;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof DomainError ? e.code : String(e);
  }
  return 'ok';
};
const input = (title: string, start = '10:00', minutes = 30) => ({ date: TODAY, title, start, minutes });

describe('planner tasks', () => {
  it('adds up to three unfinished tasks a day; finishing one makes room', async () => {
    const a = await addTask(db, input(' Write report '), TODAY);
    expect(a).toMatchObject({ title: 'Write report', date: TODAY, doneAt: null });
    await addTask(db, input('Reply messages', '11:00'), TODAY);
    await addTask(db, input('Read', '12:00'), TODAY);
    expect(await code(addTask(db, input('Fourth', '13:00'), TODAY))).toBe('plan-full');
    await setTaskDone(db, a.id, true, TODAY);
    expect(await code(addTask(db, input('Fourth', '13:00'), TODAY))).toBe('ok');
  });

  it('refuses bad blocks and past days', async () => {
    expect(await code(addTask(db, input(''), TODAY))).toBe('plan-title-empty');
    expect(await code(addTask(db, input('Late', '23:45', 30), TODAY))).toBe('plan-past-midnight');
    expect(await code(addTask(db, { ...input('Old'), date: YESTERDAY }, TODAY))).toBe('plan-date');
  });

  it('done on its own day pays +2; undoing takes it back; done later pays nothing', async () => {
    const a = await addTask(db, input('Write report'), TODAY);
    await setTaskDone(db, a.id, true, TODAY);
    expect(await fish()).toBe(2);
    await setTaskDone(db, a.id, true, TODAY); // twice is once
    expect(await fish()).toBe(2);
    await setTaskDone(db, a.id, false, TODAY);
    expect(await fish()).toBe(0);
    await setTaskDone(db, a.id, true, TOMORROW);
    expect(await fish()).toBe(0);
  });

  it('moves an unfinished task to tomorrow, if tomorrow has room', async () => {
    const a = await addTask(db, input('Write report'), TODAY);
    await moveTask(db, a.id, TOMORROW, TODAY);
    expect((await db.planTasks.get(a.id))?.date).toBe(TOMORROW);
    for (const t of ['B', 'C']) await addTask(db, { ...input(t), date: TOMORROW }, TODAY);
    const d = await addTask(db, input('D'), TODAY);
    expect(await code(moveTask(db, d.id, TOMORROW, TODAY))).toBe('plan-full');
    await setTaskDone(db, d.id, true, TODAY);
    expect(await code(moveTask(db, d.id, TOMORROW, TODAY))).toBe('plan-done');
  });

  it('a dropped task leaves the day but frees its slot', async () => {
    const a = await addTask(db, input('A'), TODAY);
    await addTask(db, input('B', '11:00'), TODAY);
    await addTask(db, input('C', '12:00'), TODAY);
    await dropTask(db, a.id);
    expect(await code(addTask(db, input('D', '13:00'), TODAY))).toBe('ok');
  });

  it('edits a task', async () => {
    const a = await addTask(db, input('A'), TODAY, 1);
    await updateTask(db, a.id, { title: 'A, longer', start: '15:00', minutes: 45 }, 2);
    expect(await db.planTasks.get(a.id)).toMatchObject({ title: 'A, longer', start: '15:00', minutes: 45, updatedAt: 2 });
    expect(await code(updateTask(db, 'nope', { title: 'x', start: '10:00', minutes: 30 }))).toBe('plan-not-found');
  });

  it('replans today from now around classes and reports what no longer fits', async () => {
    await addClass(db, { title: 'Statistics', weekdays: [0], start: '12:00', minutes: 60 });
    const a = await addTask(db, input('A', '09:00', 60), TODAY);
    const b = await addTask(db, input('B', '10:00', 660), TODAY);
    const overflow = await replanFromNow(db, TODAY, 11 * 60 + 10);
    // A moves to 13:00 (11:15 + 60 would run into the 12:00 class); B no longer fits.
    expect((await db.planTasks.get(a.id))?.start).toBe('13:00');
    expect(overflow).toEqual([b.id]);
    expect((await db.planTasks.get(b.id))?.start).toBe('10:00');
  });
});

describe('weekly classes', () => {
  it('needs at least one weekday; deleting is soft', async () => {
    expect(await code(addClass(db, { title: 'Stats', weekdays: [], start: '09:00', minutes: 90 }))).toBe('plan-weekdays');
    const c = await addClass(db, { title: 'Stats', weekdays: [2, 0], start: '09:00', minutes: 90 });
    expect(c.weekdays).toEqual([0, 2]);
    await deleteClass(db, c.id, 5);
    expect((await db.planClasses.get(c.id))?.deletedAt).toBe(5);
  });
});

describe('backup', () => {
  it('round-trips planner data; older files import with an empty planner', async () => {
    const a = await addTask(db, input('A'), TODAY);
    await setTaskDone(db, a.id, true, TODAY);
    await addClass(db, { title: 'Stats', weekdays: [0], start: '09:00', minutes: 90 });
    const backup = parseBackup(JSON.parse(JSON.stringify(await createBackup(db))));
    expect(backup.data.planTasks).toHaveLength(1);
    expect(backup.data.planClasses).toHaveLength(1);

    const other = new MeowmentumDB(`test-${crypto.randomUUID()}`);
    await restoreBackup(other, backup);
    expect(await other.planTasks.count()).toBe(1);
    await other.delete();

    const v7 = { ...backup, schemaVersion: 7, data: { ...backup.data, planTasks: undefined, planClasses: undefined } };
    expect(parseBackup(JSON.parse(JSON.stringify(v7))).data.planTasks).toEqual([]);
    const broken = { ...backup, data: { ...backup.data, planTasks: [{ ...a, start: '25:00' }] } };
    expect(() => parseBackup(JSON.parse(JSON.stringify(broken)))).toThrow();
  });
});

describe('blocks and first steps', () => {
  it('blocks take no slot and pay nothing; a first step is kept and checked', async () => {
    for (const t of ['A', 'B', 'C']) await addTask(db, input(t), TODAY);
    const lunch = await addTask(db, { ...input('Lunch', '12:00', 60), kind: 'block' }, TODAY);
    expect(lunch.kind).toBe('block');
    await setTaskDone(db, lunch.id, true, TODAY);
    expect(await fish()).toBe(0);

    const t = await addTask(db, { ...input('Write', '15:00'), date: TOMORROW, firstStep: ' Open Word ' }, TODAY);
    expect(t.firstStep).toBe('Open Word');
    await updateTask(db, t.id, { title: 'Write', start: '15:00', minutes: 30 });
    expect((await db.planTasks.get(t.id))?.firstStep).toBe('Open Word');
    expect(await code(addTask(db, { ...input('X'), date: TOMORROW, firstStep: 'x'.repeat(81) }, TODAY))).toBe('plan-step-too-long');
  });
});

describe('real time', () => {
  it('starting a task stamps the first start only; done tasks are not restarted', async () => {
    const a = await addTask(db, input('A'), TODAY, 1);
    await startTask(db, a.id, 100);
    await startTask(db, a.id, 200);
    expect((await db.planTasks.get(a.id))?.startedAt).toBe(100);
    const b = await addTask(db, input('B', '11:00'), TODAY, 1);
    await setTaskDone(db, b.id, true, TODAY, 300);
    await startTask(db, b.id, 400);
    expect((await db.planTasks.get(b.id))?.startedAt).toBeNull();
  });
});
