import { describe, expect, it } from 'vitest';
import {
  actualMinutes,
  blockError,
  blocksFor,
  canAddTask,
  classesOn,
  dropStart,
  ideaError,
  MAX_IDEAS,
  endTime,
  isWeekdays,
  layoutBlocks,
  leftovers,
  nowState,
  rescheduleFromNow,
  suggestStart,
  taskEarns,
  weekCount,
  type PlanClass,
  type PlanTask,
} from './planner';

// 2026-12-21 is a Monday.
const MON = '2026-12-21';
const TUE = '2026-12-22';
const SUN = '2026-12-27';
const NEXT_MON = '2026-12-28';
const m = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

let n = 0;
function task(over: Partial<PlanTask> = {}): PlanTask {
  n++;
  return { id: `t${n}`, date: MON, kind: 'task', firstStep: '', title: `Task ${n}`, start: '10:00', minutes: 30, doneAt: null, doneOn: null, droppedAt: null, startedAt: null, createdAt: n, updatedAt: n, deletedAt: null, ...over };
}
function klass(over: Partial<PlanClass> = {}): PlanClass {
  n++;
  return { id: `c${n}`, title: 'Statistics', weekdays: [0, 2], start: '09:00', minutes: 90, createdAt: n, updatedAt: n, deletedAt: null, ...over };
}

describe('blockError', () => {
  it('accepts a normal block', () => {
    expect(blockError({ title: 'Write report', start: '10:00', minutes: 60 })).toBeNull();
    expect(blockError({ title: 'Late', start: '23:30', minutes: 30 })).toBeNull();
  });

  it('names the first broken rule', () => {
    expect(blockError({ title: '  ', start: '10:00', minutes: 30 })).toBe('plan-title-empty');
    expect(blockError({ title: 'x'.repeat(81), start: '10:00', minutes: 30 })).toBe('plan-title-too-long');
    expect(blockError({ title: 'A', start: '24:00', minutes: 30 })).toBe('plan-time');
    expect(blockError({ title: 'A', start: '10:00', minutes: 2 })).toBe('plan-length');
    expect(blockError({ title: 'A', start: '10:00', minutes: 12.5 })).toBe('plan-length');
    // A block never runs past midnight.
    expect(blockError({ title: 'A', start: '23:30', minutes: 45 })).toBe('plan-past-midnight');
  });
});

describe('tasks and fish', () => {
  it('only a task done on its own day pays', () => {
    expect(taskEarns(task({ doneAt: 1, doneOn: MON }))).toBe(true);
    expect(taskEarns(task({ doneAt: 1, doneOn: TUE }))).toBe(false);
    expect(taskEarns(task())).toBe(false);
    expect(taskEarns(task({ doneAt: 1, doneOn: MON, deletedAt: 2 }))).toBe(false);
    expect(taskEarns(task({ doneAt: 1, doneOn: MON, droppedAt: 2 }))).toBe(false);
  });

  it('blocks (meals, rests) never pay and never take a task slot', () => {
    expect(taskEarns(task({ kind: 'block', doneAt: 1, doneOn: MON }))).toBe(false);
    expect(canAddTask([task(), task(), task({ kind: 'block' }), task({ kind: 'block' })], MON)).toBe(true);
    const blocks = blocksFor(MON, [task({ kind: 'block', start: '12:00' })], []);
    expect(blocks[0]?.kind).toBe('block');
    expect(nowState(blocks, m('12:10'))).toEqual({ kind: 'empty' });
    expect(weekCount([task({ kind: 'block' }), task()], MON)).toEqual({ planned: 1, done: 0 });
    expect(leftovers([task({ kind: 'block', date: '2026-12-20' })], MON)).toEqual([]);
  });

  it('a day holds three unfinished tasks; finishing one makes room', () => {
    const three = [task(), task(), task()];
    expect(canAddTask(three, MON)).toBe(false);
    expect(canAddTask(three, TUE)).toBe(true);
    expect(canAddTask([task({ doneAt: 1, doneOn: MON }), task(), task()], MON)).toBe(true);
    expect(canAddTask([task({ droppedAt: 1 }), task(), task()], MON)).toBe(true);
  });
});

describe('classes and blocks', () => {
  it('a class shows on its weekdays only', () => {
    const c = klass({ weekdays: [0, 2] });
    expect(classesOn([c], MON)).toHaveLength(1);
    expect(classesOn([c], TUE)).toHaveLength(0);
    expect(classesOn([{ ...c, deletedAt: 5 }], MON)).toHaveLength(0);
    expect(classesOn([klass({ weekdays: [6] })], SUN)).toHaveLength(1);
  });

  it('checks weekdays', () => {
    expect(isWeekdays([0, 6])).toBe(true);
    expect(isWeekdays([])).toBe(false);
    expect(isWeekdays([7])).toBe(false);
    expect(isWeekdays([1, 1])).toBe(false);
  });

  it('puts classes and live tasks on the timeline, earliest first', () => {
    const blocks = blocksFor(MON, [task({ start: '13:00' }), task({ start: '08:00', droppedAt: 3 }), task({ start: '09:00', doneAt: 1, doneOn: MON })], [klass()]);
    expect(blocks.map((b) => [b.kind, b.start, b.done])).toEqual([
      ['class', m('09:00'), false],
      ['task', m('09:00'), true],
      ['task', m('13:00'), false],
    ]);
  });

  it('overlapping blocks sit side by side and are marked as clashing', () => {
    const placed = layoutBlocks(
      blocksFor(MON, [task({ start: '09:30', minutes: 90 }), task({ start: '10:30', minutes: 30 }), task({ start: '14:00' })], [klass({ start: '09:00', minutes: 90 })]),
    );
    const byStart = (hhmm: string) => placed.find((b) => b.start === m(hhmm))!;
    expect(byStart('09:00')).toMatchObject({ column: 0, columns: 2, clash: true });
    expect(byStart('09:30')).toMatchObject({ column: 1, columns: 2, clash: true });
    // 10:30 starts when the class ends: it only overlaps the 09:30 task, and reuses column 0.
    expect(byStart('10:30')).toMatchObject({ column: 0, columns: 2, clash: true });
    expect(byStart('14:00')).toMatchObject({ column: 0, columns: 1, clash: false });
  });

  it('back-to-back blocks do not clash', () => {
    const placed = layoutBlocks(blocksFor(MON, [task({ start: '10:00', minutes: 30 }), task({ start: '10:30', minutes: 30 })], []));
    expect(placed.every((b) => !b.clash && b.columns === 1)).toBe(true);
  });
});

describe('nowState', () => {
  const blocks = blocksFor(MON, [task({ start: '10:00', minutes: 60 }), task({ start: '14:00', minutes: 30 })], [klass()]);

  it('leads with the task running now, then a late one, then the next one', () => {
    expect(nowState(blocks, m('10:15'))).toMatchObject({ kind: 'now', block: { start: m('10:00') } });
    expect(nowState(blocks, m('12:00'))).toMatchObject({ kind: 'late', block: { start: m('10:00') } });
    expect(nowState(blocks, m('08:00'))).toMatchObject({ kind: 'next', block: { start: m('10:00') } });
    // A class running now is not "the thing to do".
    expect(nowState(blocks, m('09:15'))).toMatchObject({ kind: 'next', block: { kind: 'task' } });
  });

  it('knows when the day is empty or all done', () => {
    expect(nowState(blocksFor(MON, [], [klass()]), m('10:00'))).toEqual({ kind: 'empty' });
    expect(nowState(blocksFor(MON, [task({ doneAt: 1, doneOn: MON })], []), m('10:00'))).toEqual({ kind: 'all-done' });
  });
});

describe('rescheduleFromNow', () => {
  it('lays unfinished tasks end to end from the next quarter hour, in order', () => {
    const a = task({ start: '09:00', minutes: 60 });
    const b = task({ start: '10:00', minutes: 30 });
    const c = task({ start: '16:00', minutes: 30 });
    const done = task({ start: '08:00', doneAt: 1, doneOn: MON });
    expect(rescheduleFromNow([a, b, c, done], [], MON, m('11:05'))).toEqual({
      moves: [
        { id: a.id, start: '11:15' },
        { id: b.id, start: '12:15' },
      ],
      // c is still ahead and free: it stays at 16:00.
      overflow: [],
    });
  });

  it('steps past classes, chained ones too', () => {
    const a = task({ start: '08:00', minutes: 60 });
    const classes = [klass({ start: '09:00', minutes: 60 }), klass({ start: '10:00', minutes: 30 })];
    expect(rescheduleFromNow([a], classes, MON, m('08:40')).moves).toEqual([{ id: a.id, start: '10:30' }]);
  });

  it('reports what no longer fits before midnight', () => {
    const a = task({ start: '20:00', minutes: 120 });
    const b = task({ start: '21:00', minutes: 60 });
    // a (2 h) no longer fits; b (1 h) still does, 23:00–24:00.
    expect(rescheduleFromNow([a, b], [], MON, m('22:50'))).toEqual({ moves: [{ id: b.id, start: '23:00' }], overflow: [a.id] });
    const c = task({ start: '20:00', minutes: 30 });
    expect(rescheduleFromNow([c], [], MON, m('23:20'))).toEqual({ moves: [{ id: c.id, start: '23:30' }], overflow: [] });
  });

  it('steps past one-off blocks too, which stay put', () => {
    const a = task({ start: '11:00', minutes: 60 });
    const lunch = task({ kind: 'block', start: '12:00', minutes: 60 });
    const r = rescheduleFromNow([a, lunch], [], MON, m('11:30'));
    expect(r.moves).toEqual([{ id: a.id, start: '13:00' }]);
  });

  it('leaves other days alone', () => {
    expect(rescheduleFromNow([task({ date: TUE, start: '09:00' })], [], MON, m('12:00'))).toEqual({ moves: [], overflow: [] });
  });
});

describe('leftovers and the week', () => {
  it('finds unfinished tasks from earlier days, oldest first', () => {
    const old = task({ date: '2026-12-19' });
    const yesterday = task({ date: '2026-12-20', start: '09:00' });
    expect(leftovers([yesterday, old, task({ date: MON }), task({ date: '2026-12-20', doneAt: 1, doneOn: '2026-12-20' }), task({ date: '2026-12-20', droppedAt: 1 })], MON)).toEqual([old, yesterday]);
  });

  it('counts this week’s planned and done tasks, Monday to Sunday', () => {
    const tasks = [
      task({ date: MON, doneAt: 1, doneOn: MON }),
      task({ date: SUN }),
      task({ date: TUE, droppedAt: 1 }),
      task({ date: NEXT_MON }),
      task({ date: '2026-12-20', doneAt: 1, doneOn: '2026-12-20' }),
      task({ date: TUE, deletedAt: 1 }),
    ];
    expect(weekCount(tasks, TUE)).toEqual({ planned: 3, done: 1 });
    expect(weekCount(tasks, SUN)).toEqual({ planned: 3, done: 1 });
  });
});

describe('actual time', () => {
  it('is start to done, never guessed', () => {
    const at = (h: number, mm = 0) => new Date(2026, 11, 21, h, mm).getTime();
    expect(actualMinutes({ startedAt: at(10), doneAt: at(10, 50) })).toBe(50);
    expect(actualMinutes({ startedAt: null, doneAt: at(10, 50) })).toBeNull();
    expect(actualMinutes({ startedAt: at(10), doneAt: null })).toBeNull();
    expect(actualMinutes({ startedAt: at(10), doneAt: at(9) })).toBeNull();
    expect(actualMinutes({ startedAt: at(0), doneAt: at(23) })).toBeNull();
  });
});

describe('times', () => {
  it('suggests the next free quarter hour today, 09:00 on a later day', () => {
    const blocks = blocksFor(MON, [task({ start: '10:00', minutes: 60 })], []);
    expect(suggestStart(blocks, MON, MON, m('09:50'))).toBe('11:00');
    expect(suggestStart(blocks, MON, MON, m('08:01'))).toBe('08:15');
    expect(suggestStart([], TUE, MON, m('15:00'))).toBe('09:00');
    expect(suggestStart([], MON, MON, m('23:55'))).toBe('23:30');
  });

  it('shows a block ending at midnight as 24:00', () => {
    expect(endTime('23:30', 30)).toBe('24:00');
    expect(endTime('10:00', 45)).toBe('10:45');
  });
});

describe('the not-yet-timed list', () => {
  it('needs a title, keeps the title limit, and holds at most 30', () => {
    expect(ideaError('  ', 0)).toBe('plan-title-empty');
    expect(ideaError('x'.repeat(81), 0)).toBe('plan-title-too-long');
    expect(ideaError('Tidy the desk', MAX_IDEAS - 1)).toBeNull();
    expect(ideaError('Tidy the desk', MAX_IDEAS)).toBe('plan-ideas-full');
  });

  it('an item dropped on the timeline lands on the quarter hour and ends by midnight', () => {
    expect(dropStart(9 * 60 + 13)).toBe('09:00');
    expect(dropStart(9 * 60 + 15)).toBe('09:15');
    expect(dropStart(-20)).toBe('00:00');
    expect(dropStart(23 * 60 + 50)).toBe('23:30');
    expect(dropStart(23 * 60 + 50, 60)).toBe('23:00');
  });
});
