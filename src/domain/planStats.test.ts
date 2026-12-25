import { describe, expect, it } from 'vitest';
import { doneMinutesByHour, gridLevel, planDays, planGrid, planOutcomes, rangeStart, summarizePlan, weekdayPlan } from './planStats';
import type { PlanTask } from './planner';

const MON = '2026-12-21';
const TUE = '2026-12-22';
const WED = '2026-12-23';
let n = 0;
function task(over: Partial<PlanTask> = {}): PlanTask {
  n++;
  return { id: `t${n}`, date: MON, kind: 'task', firstStep: '', title: 'x', start: '10:00', minutes: 30, doneAt: null, doneOn: null, droppedAt: null, createdAt: n, updatedAt: n, deletedAt: null, ...over };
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
