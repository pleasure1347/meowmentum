import { addDays, eachDay, startOfWeek, toDateStr, weekdayIndex, type DateStr } from '../lib/dates';
import type { FocusSession } from './focus';
import { actualMinutes, isTask, type PlanClass, type PlanTask } from './planner';
import { toMinutes } from './sleep';

/** Focused minutes per planner task, from pomodoros started for it (finished or given up). */
export function focusMinutesByTask(sessions: readonly Pick<FocusSession, 'taskId' | 'focusedMs' | 'deletedAt'>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    if (!s.taskId || s.deletedAt !== null) continue;
    out.set(s.taskId, (out.get(s.taskId) ?? 0) + s.focusedMs / 60_000);
  }
  for (const [id, m] of out) out.set(id, Math.round(m));
  return out;
}

/**
 * A done task's real time: its pomodoros' focused minutes (pauses left out)
 * when it had any, else start to done; null when neither was recorded.
 */
export function realMinutes(t: PlanTask, focus?: ReadonlyMap<string, number>): number | null {
  const focused = focus?.get(t.id);
  if (focused !== undefined && focused >= 1) return focused;
  return actualMinutes(t);
}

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

/* ── 时间准不准: planned length against the real time (start → done) ── */

export type EstimateBucket = 'much-shorter' | 'about' | 'longer' | 'much-longer';
export const ESTIMATE_BUCKETS: readonly EstimateBucket[] = ['much-shorter', 'about', 'longer', 'much-longer'];

/** Where a real/planned ratio falls: under 0.75, 0.75–1.25, 1.25–2, 2 and over. */
export function estimateBucket(ratio: number): EstimateBucket {
  if (ratio < 0.75) return 'much-shorter';
  if (ratio < 1.25) return 'about';
  if (ratio < 2) return 'longer';
  return 'much-longer';
}

export interface Measured {
  id: string;
  date: DateStr;
  title: string;
  planned: number;
  actual: number;
}

export interface EstimateStats {
  measured: Measured[];
  /** Done tasks never started from "start focus": no real time, so no data (not guessed). */
  unmeasured: number;
  buckets: Record<EstimateBucket, number>;
  /** Median of real ÷ planned; null with nothing measured. */
  medianRatio: number | null;
  /** `short`: plans tend to be too short; `long`: too long; null under 3 measured tasks. */
  verdict: 'short' | 'long' | 'good' | null;
}

/** Fewest measured tasks before saying which way plans lean. */
export const ESTIMATE_MIN = 3;

export function estimateStats(tasks: readonly PlanTask[], from: DateStr, to: DateStr, focus?: ReadonlyMap<string, number>): EstimateStats {
  const measured: Measured[] = [];
  let unmeasured = 0;
  for (const t of tasks) {
    if (!counted(t) || t.droppedAt !== null || t.doneAt === null || t.date < from || t.date > to) continue;
    const actual = realMinutes(t, focus);
    if (actual === null) unmeasured++;
    else measured.push({ id: t.id, date: t.date, title: t.title, planned: t.minutes, actual });
  }
  measured.sort((a, b) => a.date.localeCompare(b.date));
  const buckets = { 'much-shorter': 0, about: 0, longer: 0, 'much-longer': 0 } as Record<EstimateBucket, number>;
  const ratios = measured.map((m) => m.actual / m.planned).sort((a, b) => a - b);
  for (const r of ratios) buckets[estimateBucket(r)]++;
  const mid = ratios.length / 2;
  const medianRatio = ratios.length === 0 ? null : ratios.length % 2 ? ratios[Math.floor(mid)]! : (ratios[mid - 1]! + ratios[mid]!) / 2;
  const verdict = medianRatio === null || measured.length < ESTIMATE_MIN ? null : medianRatio > 1.1 ? 'short' : medianRatio < 0.9 ? 'long' : 'good';
  return { measured, unmeasured, buckets, medianRatio, verdict };
}

/* ── 时间去了哪里: the day's time by kind ── */

export interface SpentDay {
  date: DateStr;
  /** Done tasks: real time where recorded, else the planned length. */
  tasks: number;
  classes: number;
  /** One-off taken time (meals, rests). */
  blocks: number;
}

/** Minutes per kind for each day from `from` to `to` (never past today). Classes count from the day they were added. */
export function timeSpent(
  tasks: readonly PlanTask[],
  classes: readonly PlanClass[],
  from: DateStr,
  to: DateStr,
  today: DateStr,
  focus?: ReadonlyMap<string, number>,
): SpentDay[] {
  const last = to < today ? to : today;
  if (last < from) return [];
  const days = new Map<DateStr, SpentDay>(eachDay(from, last).map((date) => [date, { date, tasks: 0, classes: 0, blocks: 0 }]));
  for (const t of tasks) {
    const day = days.get(t.date);
    if (!day || t.deletedAt !== null || t.droppedAt !== null) continue;
    if (!isTask(t)) day.blocks += t.minutes;
    else if (t.doneAt !== null) day.tasks += realMinutes(t, focus) ?? t.minutes;
  }
  for (const c of classes) {
    if (c.deletedAt !== null) continue;
    const since = toDateStr(new Date(c.createdAt));
    for (const day of days.values()) {
      if (day.date >= since && c.weekdays.includes(weekdayIndex(day.date))) day.classes += c.minutes;
    }
  }
  return [...days.values()];
}

export interface TaskTime {
  title: string;
  minutes: number;
  count: number;
}

/** Which tasks took the most time (same title = same task, case and spaces aside). */
export function topTasks(tasks: readonly PlanTask[], from: DateStr, to: DateStr, limit = 5, focus?: ReadonlyMap<string, number>): TaskTime[] {
  const groups = new Map<string, TaskTime>();
  for (const t of tasks) {
    if (!counted(t) || t.droppedAt !== null || t.doneAt === null || t.date < from || t.date > to) continue;
    const key = t.title.trim().toLowerCase().replace(/\s+/g, ' ');
    const g = groups.get(key) ?? { title: t.title.trim(), minutes: 0, count: 0 };
    g.minutes += realMinutes(t, focus) ?? t.minutes;
    g.count++;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.minutes - a.minutes || a.title.localeCompare(b.title)).slice(0, limit);
}

// ── The Sunday review ──────────────────────────────────────────────────────

/** Real time this far over the plan counts as "ran over" (the 超时 bucket and up). */
export const OVERRUN_RATIO = 1.25;
export const REVIEW_OVERRUN_MAX = 3;

export interface ReviewTask {
  id: string;
  title: string;
  date: DateStr;
}

export interface Overrun extends ReviewTask {
  planned: number;
  actual: number;
}

export interface WeekReview {
  from: DateStr;
  to: DateStr;
  /** The Monday after: where "the first thing next week" goes. */
  nextMonday: DateStr;
  planned: number;
  done: ReviewTask[];
  /** Done tasks with a real time; "ran over" only speaks about these. */
  measured: number;
  /** Ran over the most, worst first (at most three). */
  overran: Overrun[];
}

/** The review is offered on Sundays, the week's last day. */
export const isReviewDay = (today: DateStr) => weekdayIndex(today) === 6;

/** This week (Monday to Sunday) in tasks: what got done, and what took longer than planned. */
export function weekReview(tasks: readonly PlanTask[], today: DateStr, focus?: ReadonlyMap<string, number>): WeekReview {
  const from = startOfWeek(today);
  const to = addDays(from, 6);
  const week = tasks.filter((t) => t.deletedAt === null && isTask(t) && t.date >= from && t.date <= to);
  const finished = week.filter((t) => t.doneAt !== null && t.droppedAt === null).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const overran: Overrun[] = [];
  let measured = 0;
  for (const t of finished) {
    const actual = realMinutes(t, focus);
    if (actual === null) continue;
    measured++;
    if (actual >= t.minutes * OVERRUN_RATIO) overran.push({ id: t.id, title: t.title, date: t.date, planned: t.minutes, actual });
  }
  overran.sort((a, b) => b.actual / b.planned - a.actual / a.planned);
  return {
    from,
    to,
    nextMonday: addDays(from, 7),
    planned: week.length,
    done: finished.map((t) => ({ id: t.id, title: t.title, date: t.date })),
    measured,
    overran: overran.slice(0, REVIEW_OVERRUN_MAX),
  };
}
