import { describe, expect, it } from 'vitest';
import {
  doneMinutesByHour,
  estimateBucket,
  estimateStats,
  focusMinutesByTask,
  isReviewDay,
  weekReview,
  realMinutes,
  gridLevel,
  planDays,
  planGrid,
  planOutcomes,
  rangeStart,
  summarizePlan,
  timeSpent,
  topTasks,
  weekdayPlan,
} from './planStats';
import type { PlanClass, PlanTask } from './planner';

const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';
let n = 0;
function task(over: Partial<PlanTask> = {}): PlanTask {
  n++;
  return { id: `t${n}`, date: MON, kind: 'task', firstStep: '', title: 'x', start: '10:00', minutes: 30, doneAt: null, doneOn: null, droppedAt: null, startedAt: null, createdAt: n, updatedAt: n, deletedAt: null, ...over };
}
const done = (over: Partial<PlanTask> = {}) => task({ doneAt: 1, doneOn: over.date ?? MON, ...over });

describe('planner stats', () => {
  const tasks = [
    done({ minutes: 60 }),
    task({ droppedAt: 1 }),
    task(),
    done({ date: WED, start: '10:30', minutes: 60 }),
    task({ kind: 'block', doneAt: 1 }),
    done({ deletedAt: 1 }),
  ];

  it('counts each day, empty days included; blocks and deleted tasks never count', () => {
    expect(planDays(tasks, MON, WED)).toEqual([
      { date: MON, planned: 3, done: 1, dropped: 1, doneMinutes: 60 },
      { date: TUE, planned: 0, done: 0, dropped: 0, doneMinutes: 0 },
      { date: WED, planned: 1, done: 1, dropped: 0, doneMinutes: 60 },
    ]);
  });

  it('rates are over planned tasks only: an empty day is not a miss', () => {
    expect(summarizePlan(planDays(tasks, MON, WED))).toEqual({ planned: 4, done: 2, rate: 0.5, plannedDays: 2, doneDays: 2, doneMinutes: 120 });
    expect(summarizePlan(planDays([], MON, WED)).rate).toBeNull();
  });

  it('groups by weekday, Monday first', () => {
    const w = weekdayPlan(planDays(tasks, MON, WED));
    expect(w[0]).toEqual({ planned: 3, done: 1 });
    expect(w[1]).toEqual({ planned: 0, done: 0 });
    expect(w[2]).toEqual({ planned: 1, done: 1 });
  });

  it('spreads done minutes over the hours they cover', () => {
    const hours = doneMinutesByHour(tasks, MON, WED);
    expect(hours[10]).toBe(60 + 30);
    expect(hours[11]).toBe(30);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(120);
    expect(doneMinutesByHour([done({ start: '23:30', minutes: 30 })], MON, MON)[23]).toBe(30);
  });

  it('says what became of the planned tasks', () => {
    const ahead = task({ date: WED });
    expect(planOutcomes([...tasks, ahead], MON, WED, TUE)).toEqual({ done: 2, dropped: 1, open: 1, ahead: 1 });
  });

  it('the activity grid runs Monday to Sunday, ending with this week', () => {
    const grid = planGrid(tasks, TUE, 3);
    expect(grid).toHaveLength(3);
    expect(grid[2]![0]).toMatchObject({ date: MON, planned: 3, done: 1, future: false });
    expect(grid[2]![2]).toMatchObject({ date: WED, future: true });
    expect(grid[0]![0]!.date).toBe('2026-12-07');
    expect(gridLevel({ date: MON, planned: 3, done: 0, future: false })).toBe(0);
    expect(gridLevel({ date: MON, planned: 5, done: 4, future: false })).toBe(3);
  });

  it('a range ends today', () => {
    expect(rangeStart(7, WED)).toBe('2026-12-17');
  });
});

const at = (date: string, h: number, m = 0) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)), h, m).getTime();
const timed = (date: string, planned: number, actual: number, over: Partial<PlanTask> = {}) =>
  done({ date, minutes: planned, startedAt: at(date, 10), doneAt: at(date, 10) + actual * 60_000, ...over });

describe('时间准不准: planned against real time', () => {
  it('only measured tasks count; the rest are "no data", never guessed', () => {
    const s = estimateStats([timed(MON, 30, 45), timed(MON, 60, 60), timed(TUE, 30, 90), done({ date: TUE }), task({ date: TUE })], MON, WED);
    expect(s.measured.map((m) => [m.planned, m.actual])).toEqual([
      [30, 45],
      [60, 60],
      [30, 90],
    ]);
    expect(s.unmeasured).toBe(1);
    expect(s.buckets).toEqual({ 'much-shorter': 0, about: 1, longer: 1, 'much-longer': 1 });
    expect(s.medianRatio).toBe(1.5);
    expect(s.verdict).toBe('short');
  });

  it('says which way plans lean only from three measured tasks', () => {
    expect(estimateStats([timed(MON, 60, 30), timed(MON, 60, 40)], MON, MON).verdict).toBeNull();
    expect(estimateStats([timed(MON, 60, 30), timed(MON, 60, 40), timed(MON, 60, 45)], MON, MON).verdict).toBe('long');
    expect(estimateStats([timed(MON, 60, 60), timed(MON, 60, 62), timed(MON, 60, 58)], MON, MON).verdict).toBe('good');
    expect(estimateStats([], MON, MON).medianRatio).toBeNull();
  });

  it('buckets ratios at 0.75, 1.25 and 2', () => {
    expect([0.5, 0.75, 1.24, 1.25, 1.99, 2].map(estimateBucket)).toEqual(['much-shorter', 'about', 'about', 'longer', 'longer', 'much-longer']);
  });
});

describe('时间去了哪里: time by kind', () => {
  const klass = (over: Partial<PlanClass> = {}): PlanClass => ({ id: 'c', title: 'Stats', weekdays: [0, 2], start: '09:00', minutes: 90, createdAt: at(MON, 8), updatedAt: 0, deletedAt: null, ...over });

  it('splits each day into done tasks, classes and blocks, never past today', () => {
    const tasks = [timed(MON, 30, 50), done({ date: MON, minutes: 45 }), task({ date: MON, minutes: 60 }), task({ date: MON, kind: 'block', minutes: 45 }), task({ date: MON, kind: 'block', droppedAt: 1 })];
    expect(timeSpent(tasks, [klass()], MON, WED, TUE)).toEqual([
      { date: MON, tasks: 50 + 45, classes: 90, blocks: 45 },
      { date: TUE, tasks: 0, classes: 0, blocks: 0 },
    ]);
  });

  it('counts a class only from the day it was added', () => {
    const later = klass({ createdAt: at(WED, 8) });
    expect(timeSpent([], [later], MON, WED, WED).map((d) => d.classes)).toEqual([0, 0, 90]);
    expect(timeSpent([], [], WED, WED, TUE)).toEqual([]);
  });

  it('ranks tasks by time taken, same title together', () => {
    const tasks = [timed(MON, 30, 50, { title: 'Read' }), done({ title: ' read ', minutes: 30 }), done({ title: 'Run', minutes: 60 }), task({ title: 'Skip' })];
    expect(topTasks(tasks, MON, WED)).toEqual([
      { title: 'Read', minutes: 80, count: 2 },
      { title: 'Run', minutes: 60, count: 1 },
    ]);
  });
});

describe('pomodoros tied to a task', () => {
  it('real time is the focused minutes of its pomodoros when it had any', () => {
    const t1 = timed(MON, 30, 90, { id: 'a' });
    const focus = focusMinutesByTask([
      { taskId: 'a', focusedMs: 25 * 60_000, deletedAt: null },
      { taskId: 'a', focusedMs: 12 * 60_000 + 20_000, deletedAt: null },
      { taskId: 'a', focusedMs: 25 * 60_000, deletedAt: 5 },
      { taskId: null, focusedMs: 25 * 60_000, deletedAt: null },
    ]);
    expect(focus.get('a')).toBe(37);
    expect(realMinutes(t1, focus)).toBe(37);
    // Without pomodoros: start to done.
    expect(realMinutes(t1, new Map())).toBe(90);
    expect(realMinutes(done({ id: 'b' }), focus)).toBeNull();
    expect(estimateStats([t1], MON, MON, focus).measured[0]?.actual).toBe(37);
  });
});

describe('the Sunday review', () => {
  const SUN = '2026-12-27';
  it('is offered on Sundays only', () => {
    expect(isReviewDay(SUN)).toBe(true);
    expect(isReviewDay('2026-12-26')).toBe(false);
    expect(isReviewDay('2026-12-21')).toBe(false);
  });

  it('lists the week’s done tasks and the ones that ran over, worst first', () => {
    const tasks = [
      timed('2026-12-22', 30, 60, { id: 'double', title: 'Double' }), // 2×
      timed('2026-12-23', 60, 80, { id: 'over', title: 'Over' }), // 1.33×
      timed('2026-12-24', 60, 70, { id: 'fine', title: 'Fine' }), // 1.17×: not over
      done({ id: 'untimed', date: '2026-12-21', title: 'Untimed' }),
      done({ id: 'dropped', date: '2026-12-21', droppedAt: 1 }),
      done({ id: 'lastweek', date: '2026-12-20' }),
      done({ id: 'block', date: '2026-12-22', kind: 'block' }),
      task({ id: 'open', date: '2026-12-26' }),
    ];
    const r = weekReview(tasks, SUN);
    expect(r).toMatchObject({ from: '2026-12-21', to: SUN, nextMonday: '2026-12-28', planned: 6, measured: 3 });
    expect(r.done.map((x) => x.id)).toEqual(['untimed', 'double', 'over', 'fine']);
    expect(r.overran.map((x) => [x.id, x.planned, x.actual])).toEqual([
      ['double', 30, 60],
      ['over', 60, 80],
    ]);
    // Pomodoros win over start-to-done.
    expect(weekReview(tasks, SUN, new Map([['double', 25]])).overran.map((x) => x.id)).toEqual(['over']);
  });
});
