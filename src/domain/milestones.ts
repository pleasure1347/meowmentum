import { addDays, type DateStr } from '../lib/dates';
import { isFinished, type FocusSession } from './focus';
import type { CheckIn, Completion, Habit } from './types';

/** Streak lengths that earn a badge, for each habit and for check-ins (SPEC §9). */
export const STREAK_TARGETS: readonly number[] = [7, 21, 30, 50, 100, 200, 365];
/** Total focus hours that earn a badge (SPEC §9). */
export const FOCUS_HOUR_TARGETS: readonly number[] = [10, 50, 100, 500];
/** Fish per streak day or focus hour of a milestone: 30 days pays 60, one backfill card (2026-12-10 user decision). */
export const MILESTONE_FISH_PER_UNIT = 2;

const HOUR_MS = 3_600_000;

export const milestoneFish = (target: number): number => target * MILESTONE_FISH_PER_UNIT;

/** The three columns of the achievement wall (SPEC §9). */
export type MilestoneKind = 'checkin' | 'habit' | 'focus';

export interface Milestone {
  /** `checkin:7`, `habit:<habitId>:30` or `focus:10`; also the celebrated marker. */
  id: string;
  kind: MilestoneKind;
  /** Streak days, or focus hours. */
  target: number;
  /** Set for `habit` milestones. */
  habitId: string | null;
  /** Local date it was first reached. */
  reachedOn: DateStr;
  fish: number;
}

export const milestoneId = (kind: MilestoneKind, target: number, habitId: string | null = null): string =>
  kind === 'habit' ? `habit:${habitId}:${target}` : `${kind}:${target}`;

/** For each target some run of consecutive days reached, the day that run first got that long. */
export function streakReached(days: Iterable<DateStr>, targets: readonly number[]): Map<number, DateStr> {
  const reached = new Map<number, DateStr>();
  let run = 0;
  let prev: DateStr | null = null;
  for (const d of [...new Set(days)].sort()) {
    run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
    prev = d;
    for (const target of targets) {
      if (run === target && !reached.has(target)) reached.set(target, d);
    }
  }
  return reached;
}

type FocusRecord = Pick<FocusSession, 'date' | 'endedAt' | 'focusedMs' | 'status' | 'deletedAt'>;

/** Total hours of finished pomodoros. */
export function focusHours(sessions: readonly FocusRecord[]): number {
  return sessions.filter(isFinished).reduce((sum, s) => sum + s.focusedMs, 0) / HOUR_MS;
}

/** For each hour target the running total of finished pomodoros reached, the day it got there. */
export function focusReached(sessions: readonly FocusRecord[], targets: readonly number[]): Map<number, DateStr> {
  const reached = new Map<number, DateStr>();
  let total = 0;
  for (const s of sessions.filter(isFinished).sort((a, b) => a.endedAt - b.endedAt)) {
    total += s.focusedMs;
    for (const target of targets) {
      if (total >= target * HOUR_MS && !reached.has(target)) reached.set(target, s.date);
    }
  }
  return reached;
}

export interface MilestoneSources {
  habits: readonly Pick<Habit, 'id' | 'startDate' | 'deletedAt'>[];
  completions: readonly Pick<Completion, 'habitId' | 'date' | 'deletedAt'>[];
  checkIns: readonly Pick<CheckIn, 'date' | 'deletedAt'>[];
  focusSessions: readonly FocusRecord[];
}

const KIND_ORDER: Record<MilestoneKind, number> = { checkin: 0, habit: 1, focus: 2 };

/**
 * Every milestone reached so far, oldest first. Derived from the records and
 * never stored: unchecking the days of the only long-enough run takes the
 * milestone (and its fish) back, and a deleted habit's milestones go with
 * its check marks. Archived habits keep theirs.
 */
export function reachedMilestones({ habits, completions, checkIns, focusSessions }: MilestoneSources): Milestone[] {
  const out: Milestone[] = [];
  const add = (kind: MilestoneKind, reached: Map<number, DateStr>, habitId: string | null = null) => {
    for (const [target, reachedOn] of reached) {
      out.push({ id: milestoneId(kind, target, habitId), kind, target, habitId, reachedOn, fish: milestoneFish(target) });
    }
  };

  add('checkin', streakReached(checkIns.filter((c) => c.deletedAt === null).map((c) => c.date), STREAK_TARGETS));

  const daysByHabit = new Map<string, DateStr[]>();
  for (const c of completions) {
    if (c.deletedAt !== null) continue;
    const list = daysByHabit.get(c.habitId) ?? [];
    list.push(c.date);
    daysByHabit.set(c.habitId, list);
  }
  for (const habit of habits) {
    if (habit.deletedAt !== null) continue;
    const days = (daysByHabit.get(habit.id) ?? []).filter((d) => d >= habit.startDate);
    add('habit', streakReached(days, STREAK_TARGETS), habit.id);
  }

  add('focus', focusReached(focusSessions, FOCUS_HOUR_TARGETS));

  return out.sort(
    (a, b) => a.reachedOn.localeCompare(b.reachedOn) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.target - b.target,
  );
}

/**
 * The smallest target not reached yet, or null when all are. Not simply the
 * next one above the current streak: an earlier, longer run may already have
 * reached it.
 */
export function nextTarget(targets: readonly number[], reached: ReadonlySet<number>): number | null {
  return targets.find((t) => !reached.has(t)) ?? null;
}

/** One row of the achievement wall: its lit medals and the way to the next one. */
export interface TrackProgress {
  /** Target → the milestone that reached it. */
  reached: Map<number, Milestone>;
  /** The next medal to light; null once every one is. */
  next: number | null;
  /** Days (or hours) from `current` to `next`; null once every medal is lit. */
  remaining: number | null;
}

/**
 * Progress along `targets` for one track's milestones, given where it stands
 * now: the current streak in days, or total focus hours. The next medal is
 * measured from the current run, not from an older, longer one.
 */
export function trackProgress(targets: readonly number[], milestones: readonly Milestone[], current: number): TrackProgress {
  const reached = new Map(milestones.map((m) => [m.target, m]));
  const next = nextTarget(targets, new Set(reached.keys()));
  return { reached, next, remaining: next === null ? null : Math.max(0, next - current) };
}
