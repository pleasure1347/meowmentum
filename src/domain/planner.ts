import { addDays, startOfWeek, weekdayIndex, type DateStr } from '../lib/dates';
import type { DomainErrorCode } from './errors';
import { fromMinutes, isTimeStr, toMinutes, type TimeStr } from './sleep';
import type { SyncFields } from './types';

/**
 * The daily planner (SPEC §5c). A day holds up to three one-off tasks, each
 * a time block (start + length); the week's fixed blocks (classes) show on
 * the same timeline. The Today page leads with "do this now", because the old
 * to-do lists failed on the days they were never opened.
 */

export const PLAN_FISH = 2;
/** Unfinished tasks a day can hold; finishing one makes room for another. */
export const MAX_OPEN_TASKS = 3;
export const PLAN_TITLE_MAX = 80;
export const FIRST_STEP_MAX = 80;
export const DAY_MINUTES = 24 * 60;
export const MIN_BLOCK = 5;
export const MAX_BLOCK = 12 * 60;
export const DEFAULT_BLOCK = 30;
/** New blocks and rescheduled ones land on quarter hours. */
export const SNAP = 15;
/** From this time the planner turns to tomorrow (review today, plan tomorrow). */
export const EVENING_FROM = 20 * 60;

/**
 * `task`: one of the day's (at most three) things to do, pays fish when done.
 * `block`: time that is simply taken (a meal, a rest, an appointment): on the
 * timeline, never counted, never "the thing to do".
 */
export type PlanKind = 'task' | 'block';

/** A one-off task or block on one day. Moving it to another day keeps its id. */
export interface PlanTask extends SyncFields {
  id: string;
  date: DateStr;
  kind: PlanKind;
  title: string;
  /** Optional tiny first action ("open Word"), shown with "do this now". */
  firstStep: string;
  start: TimeStr;
  /** Length in minutes; a block never runs past midnight. */
  minutes: number;
  doneAt: number | null;
  /** The local day it was marked done: only done on its own day pays fish. */
  doneOn: DateStr | null;
  /** "Not doing it": kept for the week's count, off the timeline. */
  droppedAt: number | null;
  /** When work on it began ("start focus"); with doneAt it gives the real time taken. */
  startedAt: number | null;
}

/** A block that repeats every week, e.g. a class. Weekdays: Monday = 0 … Sunday = 6. */
export interface PlanClass extends SyncFields {
  id: string;
  title: string;
  weekdays: number[];
  start: TimeStr;
  minutes: number;
}

export interface BlockInput {
  title: string;
  start: string;
  minutes: number;
}

/** First rule a block breaks, or null. */
export function blockError(input: BlockInput): DomainErrorCode | null {
  const title = input.title.trim();
  if (!title) return 'plan-title-empty';
  if ([...title].length > PLAN_TITLE_MAX) return 'plan-title-too-long';
  if (!isTimeStr(input.start)) return 'plan-time';
  if (!Number.isInteger(input.minutes) || input.minutes < MIN_BLOCK || input.minutes > MAX_BLOCK) return 'plan-length';
  if (toMinutes(input.start) + input.minutes > DAY_MINUTES) return 'plan-past-midnight';
  return null;
}

export const isWeekdays = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) && new Set(v).size === v.length;

export const isPlanKind = (v: unknown): v is PlanKind => v === 'task' || v === 'block';
export const isLive = (t: PlanTask) => t.deletedAt === null && t.droppedAt === null;
export const isTask = (t: Pick<PlanTask, 'kind'>) => t.kind !== 'block';
/** A task (not a block) still to do. */
export const isOpen = (t: PlanTask) => isLive(t) && isTask(t) && t.doneAt === null;

/** Done on its own day: +2. Marking an older day done is free; blocks never pay. */
export const taskEarns = (t: Pick<PlanTask, 'kind' | 'date' | 'doneAt' | 'doneOn' | 'deletedAt' | 'droppedAt'>): boolean =>
  t.kind !== 'block' && t.deletedAt === null && t.droppedAt === null && t.doneAt !== null && t.doneOn === t.date;

/** Longest stretch from start to done that still counts as one sitting. */
export const MAX_ACTUAL_MINUTES = 12 * 60;

/**
 * Real time from start to done, in minutes; null when it was never started,
 * isn't done, or the span is implausible (a day apart, clock trouble). Never guessed.
 */
export function actualMinutes(t: Pick<PlanTask, 'startedAt' | 'doneAt'>): number | null {
  if (t.startedAt === null || t.doneAt === null || t.doneAt <= t.startedAt) return null;
  const minutes = Math.round((t.doneAt - t.startedAt) / 60_000);
  return minutes < 1 || minutes > MAX_ACTUAL_MINUTES ? null : minutes;
}

export const tasksOn = (tasks: readonly PlanTask[], date: DateStr) => tasks.filter((t) => t.date === date && isLive(t));
export const openCount = (tasks: readonly PlanTask[], date: DateStr) => tasks.filter((t) => t.date === date && isOpen(t)).length;
export const canAddTask = (tasks: readonly PlanTask[], date: DateStr) => openCount(tasks, date) < MAX_OPEN_TASKS;

export const classesOn = (classes: readonly PlanClass[], date: DateStr) =>
  classes.filter((c) => c.deletedAt === null && c.weekdays.includes(weekdayIndex(date)));

export interface Block {
  /** `block`: a one-off taken time; `class`: a weekly one. */
  kind: 'task' | 'block' | 'class';
  id: string;
  title: string;
  /** Minutes after midnight. */
  start: number;
  end: number;
  done: boolean;
}

/** Everything on the day's timeline, earliest first (classes before tasks at the same time). */
export function blocksFor(date: DateStr, tasks: readonly PlanTask[], classes: readonly PlanClass[]): Block[] {
  const blocks: Block[] = [
    ...classesOn(classes, date).map((c) => ({ kind: 'class' as const, id: c.id, title: c.title, start: toMinutes(c.start), end: toMinutes(c.start) + c.minutes, done: false })),
    ...tasksOn(tasks, date).map((t) => ({ kind: isTask(t) ? ('task' as const) : ('block' as const), id: t.id, title: t.title, start: toMinutes(t.start), end: toMinutes(t.start) + t.minutes, done: t.doneAt !== null })),
  ];
  const rank = { class: 0, block: 1, task: 2 } as const;
  return blocks.sort((a, b) => a.start - b.start || rank[a.kind] - rank[b.kind] || a.end - b.end);
}

const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

export interface PlacedBlock extends Block {
  /** Side-by-side position among blocks that overlap it. */
  column: number;
  columns: number;
  /** Shares time with another block. */
  clash: boolean;
}

/**
 * Lay blocks out like a calendar: blocks that overlap sit side by side, each
 * group as wide as it needs, and both are marked as clashing.
 */
export function layoutBlocks(blocks: readonly Block[]): PlacedBlock[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.end - b.end);
  const placed: PlacedBlock[] = [];
  let group: PlacedBlock[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    const columns = Math.max(1, ...group.map((b) => b.column + 1));
    for (const b of group) b.columns = columns;
    group = [];
  };
  for (const block of sorted) {
    if (block.start >= groupEnd) closeGroup();
    const taken = new Set(group.filter((b) => overlaps(b, block)).map((b) => b.column));
    let column = 0;
    while (taken.has(column)) column++;
    const p: PlacedBlock = { ...block, column, columns: 1, clash: false };
    for (const other of group) {
      if (overlaps(other, p)) {
        other.clash = true;
        p.clash = true;
      }
    }
    group.push(p);
    placed.push(p);
    groupEnd = Math.max(groupEnd, block.end);
  }
  closeGroup();
  return placed;
}

export type NowState =
  | { kind: 'now'; block: Block } // a task is running now
  | { kind: 'late'; block: Block } // its time has passed and it isn't done
  | { kind: 'next'; block: Block } // the next task today
  | { kind: 'all-done' } // today's tasks are all done
  | { kind: 'empty' }; // nothing planned today

/**
 * What the Today card leads with: the task running now; else the earliest one
 * whose time has passed undone; else the next one; else all done or empty.
 * Classes are context, never "the thing to do".
 */
export function nowState(blocks: readonly Block[], nowMinutes: number): NowState {
  const tasks = blocks.filter((b) => b.kind === 'task');
  if (tasks.length === 0) return { kind: 'empty' };
  const open = tasks.filter((b) => !b.done);
  if (open.length === 0) return { kind: 'all-done' };
  const running = open.find((b) => b.start <= nowMinutes && nowMinutes < b.end);
  if (running) return { kind: 'now', block: running };
  const late = open.find((b) => b.end <= nowMinutes);
  if (late) return { kind: 'late', block: late };
  return { kind: 'next', block: open.find((b) => b.start > nowMinutes)! };
}

export const roundUp = (minutes: number, step = SNAP) => Math.ceil(minutes / step) * step;
export const snapDown = (minutes: number, step = SNAP) => Math.floor(minutes / step) * step;

export interface Reschedule {
  moves: { id: string; start: TimeStr }[];
  /** Tasks that no longer fit before midnight (move them to tomorrow, or drop them). */
  overflow: string[];
}

/**
 * "Replan from now": today's unfinished tasks keep their order and length and
 * are laid end to end from now (next quarter hour), each at its own time if
 * that is still ahead and free, stepping past classes. Done tasks stay put.
 */
export function rescheduleFromNow(tasks: readonly PlanTask[], classes: readonly PlanClass[], date: DateStr, nowMinutes: number): Reschedule {
  // Classes and one-off blocks stay where they are.
  const fixed = [...classesOn(classes, date), ...tasksOn(tasks, date).filter((t) => !isTask(t))]
    .map((c) => ({ start: toMinutes(c.start), end: toMinutes(c.start) + c.minutes }))
    .sort((a, b) => a.start - b.start);
  const open = tasks.filter((t) => t.date === date && isOpen(t)).sort((a, b) => toMinutes(a.start) - toMinutes(b.start) || a.createdAt - b.createdAt);
  const moves: Reschedule['moves'] = [];
  const overflow: string[] = [];
  let cursor = roundUp(nowMinutes);
  for (const task of open) {
    let start = Math.max(cursor, toMinutes(task.start));
    // Step past any class in the way (classes may chain).
    for (let moved = true; moved; ) {
      moved = false;
      for (const c of fixed) {
        if (overlaps(c, { start, end: start + task.minutes })) {
          start = roundUp(c.end);
          moved = true;
        }
      }
    }
    if (start + task.minutes > DAY_MINUTES) {
      overflow.push(task.id);
      continue;
    }
    if (start !== toMinutes(task.start)) moves.push({ id: task.id, start: fromMinutes(start) });
    cursor = start + task.minutes;
  }
  return { moves, overflow };
}

/** Unfinished tasks left on days before today: the card asks "move to today, or drop?". */
export const leftovers = (tasks: readonly PlanTask[], today: DateStr) =>
  tasks.filter((t) => t.date < today && isOpen(t)).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));

export interface WeekCount {
  planned: number;
  done: number;
}

/** This week (Monday to Sunday): tasks planned (dropped ones included: they were planned) and done. */
export function weekCount(tasks: readonly PlanTask[], today: DateStr): WeekCount {
  const from = startOfWeek(today);
  const to = addDays(from, 6);
  const week = tasks.filter((t) => t.deletedAt === null && isTask(t) && t.date >= from && t.date <= to);
  return { planned: week.length, done: week.filter((t) => t.doneAt !== null && t.droppedAt === null).length };
}

/** A sensible start for a new task: the next free quarter hour today (or 09:00 on a later day). */
export function suggestStart(blocks: readonly Block[], date: DateStr, today: DateStr, nowMinutes: number, minutes = DEFAULT_BLOCK): TimeStr {
  let start = date === today ? roundUp(nowMinutes) : 9 * 60;
  for (let moved = true; moved; ) {
    moved = false;
    for (const b of blocks) {
      if (overlaps(b, { start, end: start + minutes })) {
        start = roundUp(b.end);
        moved = true;
      }
    }
  }
  return fromMinutes(Math.min(start, DAY_MINUTES - minutes));
}

export const endTime = (start: TimeStr, minutes: number): TimeStr => (toMinutes(start) + minutes >= DAY_MINUTES ? '24:00' : fromMinutes(toMinutes(start) + minutes));

// ── Not yet timed: the list (SPEC §5c) ─────────────────────────────────────

/** Something to do, jotted down before it has a day and a time. Giving it a time turns it into a task. */
export interface PlanIdea extends SyncFields {
  id: string;
  title: string;
}

/** The list stays short enough to read at a glance. */
export const MAX_IDEAS = 30;

/** First rule a new list item breaks, or null. */
export function ideaError(title: string, liveCount: number): DomainErrorCode | null {
  const clean = title.trim();
  if (!clean) return 'plan-title-empty';
  if ([...clean].length > PLAN_TITLE_MAX) return 'plan-title-too-long';
  if (liveCount >= MAX_IDEAS) return 'plan-ideas-full';
  return null;
}

/** Where an item dropped on the timeline at `minute` starts: on the quarter hour, ending by midnight. */
export function dropStart(minute: number, minutes = DEFAULT_BLOCK): TimeStr {
  return fromMinutes(Math.min(Math.max(snapDown(minute), 0), DAY_MINUTES - minutes));
}
