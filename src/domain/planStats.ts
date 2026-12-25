import { addDays, eachDay, startOfWeek, weekdayIndex, type DateStr } from '../lib/dates';
import { isTask, type PlanTask } from './planner';
import { toMinutes } from './sleep';

/**
 * Planner statistics (SPEC §5c). Only tasks count (blocks are just taken
 * time). A day with nothing planned is not a miss: rates are over planned
 * tasks only, and empty days are left blank, never shown as failures.
 */

export const PLAN_RANGES = [7, 30, 90] as const;
export type PlanRange = (typeof PLAN_RANGES)[number];
/** Weeks in the activity grid (about four months). */
export const GRID_WEEKS = 17;

export interface PlanDay {
  date: DateStr;
  planned: number;
  done: number;
  dropped: number;
  /** Planned length of the tasks done that day. */
  doneMinutes: number;
}

const counted = (t: PlanTask) => t.deletedAt === null && isTask(t);

/** One row per day from `from` to `to`, empty days included. */
export function planDays(tasks: readonly PlanTask[], from: DateStr, to: DateStr): PlanDay[] {
  const byDate = new Map<DateStr, PlanDay>(eachDay(from, to).map((date) => [date, { date, planned: 0, done: 0, dropped: 0, doneMinutes: 0 }]));
  for (const t of tasks) {
    const day = byDate.get(t.date);
    if (!day || !counted(t)) continue;
    day.planned++;
    if (t.droppedAt !== null) day.dropped++;
    else if (t.doneAt !== null) {
      day.done++;
      day.doneMinutes += t.minutes;
    }
  }
  return [...byDate.values()];
}

export interface PlanSummary {
  planned: number;
  done: number;
  /** done / planned; null with nothing planned. */
  rate: number | null;
  /** Days with something planned, and days with something done. */
  plannedDays: number;
  doneDays: number;
  doneMinutes: number;
}

export function summarizePlan(days: readonly PlanDay[]): PlanSummary {
  let planned = 0;
  let done = 0;
  let doneMinutes = 0;
  let plannedDays = 0;
  let doneDays = 0;
  for (const d of days) {
    planned += d.planned;
    done += d.done;
    doneMinutes += d.doneMinutes;
    if (d.planned > 0) plannedDays++;
    if (d.done > 0) doneDays++;
  }
  return { planned, done, rate: planned === 0 ? null : done / planned, plannedDays, doneDays, doneMinutes };
}

/** Days ending today: the last `range` days. */
export const rangeStart = (range: PlanRange, today: DateStr) => addDays(today, -(range - 1));

export interface WeekdayPlan {
  planned: number;
  done: number;
}

/** Monday first: how many were planned and done on each day of the week. */
export function weekdayPlan(days: readonly PlanDay[]): WeekdayPlan[] {
  const out = Array.from({ length: 7 }, () => ({ planned: 0, done: 0 }));
  for (const d of days) {
    const w = out[weekdayIndex(d.date)]!;
    w.planned += d.planned;
    w.done += d.done;
  }
  return out;
}

/** Minutes of done tasks falling in each hour of the day (a task spanning 10:30–11:30 gives 30 to each). */
export function doneMinutesByHour(tasks: readonly PlanTask[], from: DateStr, to: DateStr): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const t of tasks) {
    if (!counted(t) || t.droppedAt !== null || t.doneAt === null || t.date < from || t.date > to) continue;
    const start = toMinutes(t.start);
    const end = Math.min(start + t.minutes, 24 * 60);
    for (let h = Math.floor(start / 60); h * 60 < end; h++) {
      hours[h]! += Math.min(end, (h + 1) * 60) - Math.max(start, h * 60);
    }
  }
  return hours;
}

export interface Outcomes {
  done: number;
  dropped: number;
  /** Earlier days, never done or dropped. */
  open: number;
  /** Today and later, not done yet. */
  ahead: number;
}

/** What became of the tasks planned in the range. */
export function planOutcomes(tasks: readonly PlanTask[], from: DateStr, to: DateStr, today: DateStr): Outcomes {
  const out: Outcomes = { done: 0, dropped: 0, open: 0, ahead: 0 };
  for (const t of tasks) {
    if (!counted(t) || t.date < from || t.date > to) continue;
    if (t.droppedAt !== null) out.dropped++;
    else if (t.doneAt !== null) out.done++;
    else if (t.date < today) out.open++;
    else out.ahead++;
  }
  return out;
}

export interface GridCell {
  date: DateStr;
  planned: number;
  done: number;
  /** After today: not drawn. */
  future: boolean;
}

/** The activity grid: GRID_WEEKS columns of Monday-to-Sunday, the last one holding today. */
export function planGrid(tasks: readonly PlanTask[], today: DateStr, weeks = GRID_WEEKS): GridCell[][] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const days = new Map(planDays(tasks, first, addDays(startOfWeek(today), 6)).map((d) => [d.date, d]));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const date = addDays(first, w * 7 + i);
      const d = days.get(date)!;
      return { date, planned: d.planned, done: d.done, future: date > today };
    }),
  );
}

/** Colour step of a grid cell: 0 = nothing done (planned or not), 1–3 = tasks done. */
export const gridLevel = (c: GridCell): 0 | 1 | 2 | 3 => (c.done <= 0 ? 0 : c.done >= 3 ? 3 : (c.done as 1 | 2));
