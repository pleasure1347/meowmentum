import type { DateStr } from '../lib/dates';
import { DomainError } from '../domain/errors';
import {
  blockError,
  canAddTask,
  FIRST_STEP_MAX,
  ideaError,
  isOpen,
  isWeekdays,
  MAX_IDEAS,
  rescheduleFromNow,
  type BlockInput,
  type PlanClass,
  type PlanIdea,
  type PlanKind,
  type PlanTask,
} from '../domain/planner';
import type { MeowmentumDB } from './db';

/** Planner reads and writes (SPEC §5c). Every write stamps updatedAt; deletes are soft. */

function checkBlock(input: BlockInput) {
  const code = blockError(input);
  if (code) throw new DomainError(code);
}

async function liveTask(db: MeowmentumDB, id: string): Promise<PlanTask> {
  const task = await db.planTasks.get(id);
  if (!task || task.deletedAt !== null) throw new DomainError('plan-not-found');
  return task;
}

export interface TaskEdit extends BlockInput {
  /** Optional tiny first action. */
  firstStep?: string;
}

export interface TaskInput extends TaskEdit {
  date: DateStr;
  /** Default `task`; a `block` (meal, rest) takes no slot and pays nothing. */
  kind?: PlanKind;
}

function checkStep(step: string | undefined): string {
  const clean = (step ?? '').trim();
  if ([...clean].length > FIRST_STEP_MAX) throw new DomainError('plan-step-too-long', { max: FIRST_STEP_MAX });
  return clean;
}

/** A new task (only today or later, at most three unfinished a day) or block. */
export async function addTask(db: MeowmentumDB, input: TaskInput, today: DateStr, now = Date.now()): Promise<PlanTask> {
  checkBlock(input);
  const firstStep = checkStep(input.firstStep);
  const kind = input.kind ?? 'task';
  if (input.date < today) throw new DomainError('plan-date');
  return db.transaction('rw', db.planTasks, async () => {
    if (kind === 'task' && !canAddTask(await db.planTasks.where('date').equals(input.date).toArray(), input.date)) throw new DomainError('plan-full');
    const task: PlanTask = {
      id: crypto.randomUUID(),
      date: input.date,
      kind,
      title: input.title.trim(),
      firstStep,
      start: input.start,
      minutes: input.minutes,
      doneAt: null,
      doneOn: null,
      droppedAt: null,
      startedAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await db.planTasks.add(task);
    return task;
  });
}

/** Change a task's title, time, length or first step (same day). Without `firstStep`, it stays. */
export async function updateTask(db: MeowmentumDB, id: string, input: TaskEdit, now = Date.now()) {
  checkBlock(input);
  const step = input.firstStep === undefined ? undefined : checkStep(input.firstStep);
  await liveTask(db, id);
  await db.planTasks.update(id, { title: input.title.trim(), start: input.start, minutes: input.minutes, ...(step === undefined ? {} : { firstStep: step }), updatedAt: now });
}

/** Done on its own day pays +2; undoing takes it back. */
export async function setTaskDone(db: MeowmentumDB, id: string, done: boolean, today: DateStr, now = Date.now()) {
  const task = await liveTask(db, id);
  if (done === (task.doneAt !== null)) return;
  await db.planTasks.update(id, done ? { doneAt: now, doneOn: today, droppedAt: null, updatedAt: now } : { doneAt: null, doneOn: null, updatedAt: now });
}

/** Work on it began (from "start focus"): the first start counts; starting again keeps it. */
export async function startTask(db: MeowmentumDB, id: string, now = Date.now()) {
  const task = await liveTask(db, id);
  if (task.startedAt !== null || task.doneAt !== null) return;
  await db.planTasks.update(id, { startedAt: now, updatedAt: now });
}

/** Move an unfinished task to another day (today or later), keeping its time. */
export async function moveTask(db: MeowmentumDB, id: string, date: DateStr, today: DateStr, now = Date.now()) {
  if (date < today) throw new DomainError('plan-date');
  await db.transaction('rw', db.planTasks, async () => {
    const task = await liveTask(db, id);
    if (!isOpen(task)) throw new DomainError('plan-done');
    if (task.date === date) return;
    if (!canAddTask(await db.planTasks.where('date').equals(date).toArray(), date)) throw new DomainError('plan-full');
    await db.planTasks.update(id, { date, updatedAt: now });
  });
}

/** "Not doing it": off the timeline, still counted as planned this week. */
export async function dropTask(db: MeowmentumDB, id: string, now = Date.now()) {
  await liveTask(db, id);
  await db.planTasks.update(id, { droppedAt: now, updatedAt: now });
}

export async function deleteTask(db: MeowmentumDB, id: string, now = Date.now()) {
  await liveTask(db, id);
  await db.planTasks.update(id, { deletedAt: now, updatedAt: now });
}

/**
 * "Replan from now" for today. Returns the ids that no longer fit before
 * midnight (left where they were, for the user to move or drop).
 */
export async function replanFromNow(db: MeowmentumDB, today: DateStr, nowMinutes: number, now = Date.now()): Promise<string[]> {
  return db.transaction('rw', db.planTasks, db.planClasses, async () => {
    const [tasks, classes] = await Promise.all([db.planTasks.where('date').equals(today).toArray(), db.planClasses.toArray()]);
    const { moves, overflow } = rescheduleFromNow(tasks, classes, today, nowMinutes);
    for (const move of moves) await db.planTasks.update(move.id, { start: move.start, updatedAt: now });
    return overflow;
  });
}

export interface ClassInput extends BlockInput {
  weekdays: number[];
}

function checkClass(input: ClassInput) {
  checkBlock(input);
  if (!isWeekdays(input.weekdays)) throw new DomainError('plan-weekdays');
}

export async function addClass(db: MeowmentumDB, input: ClassInput, now = Date.now()): Promise<PlanClass> {
  checkClass(input);
  const block: PlanClass = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    weekdays: [...input.weekdays].sort(),
    start: input.start,
    minutes: input.minutes,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.planClasses.add(block);
  return block;
}

export async function updateClass(db: MeowmentumDB, id: string, input: ClassInput, now = Date.now()) {
  checkClass(input);
  const block = await db.planClasses.get(id);
  if (!block || block.deletedAt !== null) throw new DomainError('plan-not-found');
  await db.planClasses.update(id, { title: input.title.trim(), weekdays: [...input.weekdays].sort(), start: input.start, minutes: input.minutes, updatedAt: now });
}

export async function deleteClass(db: MeowmentumDB, id: string, now = Date.now()) {
  await db.planClasses.update(id, { deletedAt: now, updatedAt: now });
}

// ── The not-yet-timed list ─────────────────────────────────────────────────

/** Jot something down without a day or time (at most 30 on the list). */
export async function addIdea(db: MeowmentumDB, title: string, now = Date.now()): Promise<PlanIdea> {
  return db.transaction('rw', db.planIdeas, async () => {
    const live = (await db.planIdeas.toArray()).filter((i) => i.deletedAt === null).length;
    const code = ideaError(title, live);
    if (code) throw new DomainError(code, { max: code === 'plan-ideas-full' ? MAX_IDEAS : 80 });
    const idea: PlanIdea = { id: crypto.randomUUID(), title: title.trim(), createdAt: now, updatedAt: now, deletedAt: null };
    await db.planIdeas.add(idea);
    return idea;
  });
}

export async function deleteIdea(db: MeowmentumDB, id: string, now = Date.now()) {
  await db.planIdeas.update(id, { deletedAt: now, updatedAt: now });
}

/** Give a list item a day and time: it becomes a task (same rules as adding one) and leaves the list. */
export async function scheduleIdea(db: MeowmentumDB, id: string, input: TaskInput, today: DateStr, now = Date.now()): Promise<PlanTask> {
  return db.transaction('rw', db.planTasks, db.planIdeas, async () => {
    const idea = await db.planIdeas.get(id);
    if (!idea || idea.deletedAt !== null) throw new DomainError('plan-not-found');
    const task = await addTask(db, input, today, now);
    await db.planIdeas.update(id, { deletedAt: now, updatedAt: now });
    return task;
  });
}
