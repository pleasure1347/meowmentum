import { addDays, eachDay, startOfWeek, toDateStr, type DateStr } from '../lib/dates';
import type { SyncFields } from './types';

export const MINUTE = 60_000;

// ── Settings (SPEC §6) ─────────────────────────────────────────────────────

export interface FocusSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** A long break follows this many finished pomodoros. */
  longBreakEvery: number;
  /** Play the ambient sound while focusing; it pauses for breaks. */
  autoAmbient: boolean;
}

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  autoAmbient: true,
};

type Limited = 'focusMinutes' | 'shortBreakMinutes' | 'longBreakMinutes' | 'longBreakEvery';

/** Allowed values, inclusive. */
export const FOCUS_LIMITS: Record<Limited, readonly [min: number, max: number]> = {
  focusMinutes: [5, 90],
  shortBreakMinutes: [1, 30],
  longBreakMinutes: [5, 60],
  longBreakEvery: [2, 8],
};

const isInt = (v: unknown, [min, max]: readonly [number, number]): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Read stored settings, falling back to the defaults field by field. */
export function parseFocusSettings(value: unknown): FocusSettings {
  const v = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const pick = (key: Limited) => (isInt(v[key], FOCUS_LIMITS[key]) ? v[key] : DEFAULT_FOCUS_SETTINGS[key]);
  return {
    focusMinutes: pick('focusMinutes'),
    shortBreakMinutes: pick('shortBreakMinutes'),
    longBreakMinutes: pick('longBreakMinutes'),
    longBreakEvery: pick('longBreakEvery'),
    autoAmbient: typeof v.autoAmbient === 'boolean' ? v.autoAmbient : DEFAULT_FOCUS_SETTINGS.autoAmbient,
  };
}

export function isFocusSettings(value: FocusSettings): boolean {
  return (
    (Object.keys(FOCUS_LIMITS) as Limited[]).every((key) => isInt(value[key], FOCUS_LIMITS[key])) &&
    typeof value.autoAmbient === 'boolean'
  );
}

/** Fish for each finished pomodoro (SPEC §4); giving up earns nothing. */
export const FOCUS_FISH = 3;
/** A habit's pomodoro goal: this many in a day checks it (SPEC §3). */
export const FOCUS_GOAL_MIN = 1;
export const FOCUS_GOAL_MAX = 12;
export const isFocusGoal = (value: unknown): value is number => isInt(value, [FOCUS_GOAL_MIN, FOCUS_GOAL_MAX]);
/** Giving up before this much focus just cancels: no "unfinished" row for a mis-click. */
export const MIN_RECORDED_FOCUS_MS = MINUTE;

// ── Sessions ───────────────────────────────────────────────────────────────

/** One focus phase, recorded when it finishes or is given up (breaks are not recorded). */
export interface FocusSession extends SyncFields {
  /** Generated when the focus starts, so every tab and device writes the same row. */
  id: string;
  /** Local date it ended: a pomodoro counts for the day it was finished. */
  date: DateStr;
  startedAt: number;
  endedAt: number;
  /** Planned length. */
  durationMs: number;
  /** Time actually focused, pauses excluded; the full length when completed. */
  focusedMs: number;
  status: 'completed' | 'abandoned';
  /** The planner task it was started from, if any (older rows: missing). */
  taskId?: string | null;
}

export const isFinished = (s: Pick<FocusSession, 'status' | 'deletedAt'>): boolean =>
  s.deletedAt === null && s.status === 'completed';

export function pomodorosOn(sessions: readonly FocusSession[], date: DateStr): number {
  return sessions.filter((s) => isFinished(s) && s.date === date).length;
}

// ── Timer (timed by end timestamps, SPEC §6) ───────────────────────────────

export type FocusPhase = 'focus' | 'short-break' | 'long-break';
export type BreakPhase = Exclude<FocusPhase, 'focus'>;

export interface FocusRun {
  /** The session id for a focus phase; breaks get `${focusId}:break`. */
  id: string;
  phase: FocusPhase;
  startedAt: number;
  durationMs: number;
  /** When the phase ends if it keeps running; a resume pushes it later. */
  endsAt: number;
  /** Set while paused. */
  pausedAt: number | null;
  /** Time spent in finished pauses. */
  pausedMs: number;
  /** A focus started from a planner task; its session carries it. */
  taskId?: string | null;
}

export interface FocusTimer {
  /** The phase on the clock; null when idle (the next start is a focus). */
  run: FocusRun | null;
  /** Pomodoros finished in the current cycle; a long break closes the cycle. */
  cycleDone: number;
  /** Day the cycle belongs to: focusing on another day starts a new cycle. */
  cycleDate: DateStr;
}

export const idleTimer = (today: DateStr): FocusTimer => ({ run: null, cycleDone: 0, cycleDate: today });

export function remainingMs(run: FocusRun, now: number): number {
  return Math.max(0, run.endsAt - (run.pausedAt ?? now));
}

/** How long the phase has actually run: pauses left out, never past its length. */
export function elapsedMs(run: FocusRun, now: number): number {
  return Math.min(run.durationMs, Math.max(0, (run.pausedAt ?? now) - run.startedAt - run.pausedMs));
}

/** Whether a focus started now opens a new cycle: after a long break, on a new day, or once the cycle is full. */
function startsFreshCycle(timer: FocusTimer, settings: FocusSettings, today: DateStr): boolean {
  return timer.cycleDate !== today || timer.run?.phase === 'long-break' || timer.cycleDone >= settings.longBreakEvery;
}

export interface CycleState {
  /** Pomodoros done in the cycle, as the dots show them. */
  done: number;
  /** The break after the running focus, or after the next one if none runs. */
  next: BreakPhase;
}

export function cycleState(timer: FocusTimer, settings: FocusSettings, today: DateStr): CycleState {
  const before =
    timer.run?.phase === 'focus' ? timer.cycleDone : startsFreshCycle(timer, settings, today) ? 0 : timer.cycleDone;
  return {
    done: timer.run !== null ? Math.min(timer.cycleDone, settings.longBreakEvery) : before,
    next: before + 1 >= settings.longBreakEvery ? 'long-break' : 'short-break',
  };
}

/** Start focusing. During a break this skips the rest of it. */
export function startFocus(timer: FocusTimer, settings: FocusSettings, now: number, today: DateStr, id: string, taskId: string | null = null): FocusTimer {
  if (timer.run?.phase === 'focus') return timer;
  // A long break, finished or skipped, closes the cycle; so does a new day.
  const fresh = startsFreshCycle(timer, settings, today);
  const durationMs = settings.focusMinutes * MINUTE;
  return {
    run: { id, phase: 'focus', startedAt: now, durationMs, endsAt: now + durationMs, pausedAt: null, pausedMs: 0, taskId },
    cycleDone: fresh ? 0 : timer.cycleDone,
    cycleDate: today,
  };
}

export function pauseRun(timer: FocusTimer, now: number): FocusTimer {
  const run = timer.run;
  if (!run || run.pausedAt !== null) return timer;
  return { ...timer, run: { ...run, pausedAt: Math.min(now, run.endsAt) } };
}

export function resumeRun(timer: FocusTimer, now: number): FocusTimer {
  const run = timer.run;
  if (!run || run.pausedAt === null) return timer;
  const paused = Math.max(0, now - run.pausedAt);
  return { ...timer, run: { ...run, endsAt: run.endsAt + paused, pausedAt: null, pausedMs: run.pausedMs + paused } };
}

/**
 * Give up the current focus: no fish, no penalty (SPEC §6). It is recorded as
 * unfinished, unless it was under a minute, which only cancels it.
 */
export function abandonFocus(timer: FocusTimer, now: number): { timer: FocusTimer; session: FocusSession | null } {
  const run = timer.run;
  if (!run || run.phase !== 'focus') return { timer, session: null };
  const focusedMs = elapsedMs(run, now);
  const next = { ...timer, run: null };
  if (focusedMs < MIN_RECORDED_FOCUS_MS) return { timer: next, session: null };
  return {
    timer: next,
    session: {
      id: run.id,
      date: toDateStr(new Date(now)),
      startedAt: run.startedAt,
      endedAt: now,
      durationMs: run.durationMs,
      focusedMs,
      status: 'abandoned',
      taskId: run.taskId ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  };
}

/** End a break early; the next start is a focus. Skipping a long break closes the cycle. */
export function skipBreak(timer: FocusTimer): FocusTimer {
  const run = timer.run;
  if (!run || run.phase === 'focus') return timer;
  return { ...timer, run: null, cycleDone: run.phase === 'long-break' ? 0 : timer.cycleDone };
}

/**
 * With auto ambient on, does going from `prev` to `next` stop the sound?
 * Only when you leave a running focus yourself: pausing it or giving it up.
 * A focus that runs out keeps the sound through its break and after it.
 */
export function stopsAmbient(prev: FocusTimer, next: FocusTimer, now: number): boolean {
  const run = prev.run;
  if (run?.phase !== 'focus' || run.pausedAt !== null) return false;
  if (next.run?.id === run.id) return next.run.pausedAt !== null;
  return now < run.endsAt;
}

export type FocusEvent =
  | { type: 'focus-done'; session: FocusSession; next: BreakPhase }
  | { type: 'break-done'; phase: BreakPhase };

/**
 * Settle every phase whose end time has passed, each at its scheduled time:
 * a finished focus records a session and starts its break right away; a
 * finished break leaves the timer idle. Coming back after a long absence
 * (a sleeping laptop, a backgrounded phone) catches up in one call.
 */
export function advance(timer: FocusTimer, settings: FocusSettings, now: number): { timer: FocusTimer; events: FocusEvent[] } {
  let current = timer;
  const events: FocusEvent[] = [];
  // At most a focus and the break after it can end per call.
  for (let step = 0; step < 2; step++) {
    const run = current.run;
    if (!run || run.pausedAt !== null || now < run.endsAt) break;
    if (run.phase === 'focus') {
      const cycleDone = current.cycleDone + 1;
      const next: BreakPhase = cycleDone >= settings.longBreakEvery ? 'long-break' : 'short-break';
      const durationMs = (next === 'long-break' ? settings.longBreakMinutes : settings.shortBreakMinutes) * MINUTE;
      events.push({
        type: 'focus-done',
        next,
        session: {
          id: run.id,
          date: toDateStr(new Date(run.endsAt)),
          startedAt: run.startedAt,
          endedAt: run.endsAt,
          durationMs: run.durationMs,
          focusedMs: run.durationMs,
          status: 'completed',
          taskId: run.taskId ?? null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        },
      });
      current = {
        ...current,
        cycleDone,
        run: { id: `${run.id}:break`, phase: next, startedAt: run.endsAt, durationMs, endsAt: run.endsAt + durationMs, pausedAt: null, pausedMs: 0 },
      };
    } else {
      events.push({ type: 'break-done', phase: run.phase });
      current = { ...current, run: null, cycleDone: run.phase === 'long-break' ? 0 : current.cycleDone };
    }
  }
  return { timer: current, events };
}

const PHASES: readonly FocusPhase[] = ['focus', 'short-break', 'long-break'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Read the stored timer (untrusted); anything malformed resets it to idle. */
export function parseFocusTimer(value: unknown, today: DateStr): FocusTimer {
  if (typeof value !== 'object' || value === null) return idleTimer(today);
  const v = value as Record<string, unknown>;
  if (!isNum(v.cycleDone) || v.cycleDone < 0 || typeof v.cycleDate !== 'string') return idleTimer(today);
  const base = { cycleDone: Math.floor(v.cycleDone), cycleDate: v.cycleDate };
  if (v.run === null) return { ...base, run: null };
  const r = (typeof v.run === 'object' && v.run !== null ? v.run : {}) as Record<string, unknown>;
  const valid =
    typeof r.id === 'string' &&
    PHASES.includes(r.phase as FocusPhase) &&
    isNum(r.startedAt) &&
    isNum(r.durationMs) &&
    r.durationMs > 0 &&
    isNum(r.endsAt) &&
    (r.pausedAt === null || isNum(r.pausedAt)) &&
    isNum(r.pausedMs);
  if (!valid) return idleTimer(today);
  return {
    ...base,
    run: {
      id: r.id as string,
      phase: r.phase as FocusPhase,
      startedAt: r.startedAt as number,
      durationMs: r.durationMs as number,
      endsAt: r.endsAt as number,
      pausedAt: r.pausedAt as number | null,
      pausedMs: r.pausedMs as number,
      taskId: typeof r.taskId === 'string' ? r.taskId : null,
    },
  };
}

/** Countdown text: whole seconds rounded up, so a fresh 25-minute focus reads 25:00. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// ── Statistics (SPEC §6: per day, per week, time of day) ───────────────────

export type FocusRange = 7 | 30 | 90 | 'all';
export const FOCUS_RANGES: readonly FocusRange[] = [7, 30, 90, 'all'];

/** First and last day of a range ending today; `all` starts at the first finished pomodoro. */
export function focusRangeDays(sessions: readonly FocusSession[], range: FocusRange, today: DateStr): { from: DateStr; to: DateStr } {
  if (range !== 'all') return { from: addDays(today, -(range - 1)), to: today };
  const first = sessions.filter(isFinished).reduce<DateStr | null>((min, s) => (min === null || s.date < min ? s.date : min), null);
  return { from: first !== null && first < today ? first : today, to: today };
}

const inDays = (from: DateStr, to: DateStr) => (s: FocusSession) => isFinished(s) && s.date >= from && s.date <= to;
const toMinutes = (ms: number) => ms / MINUTE;

export interface FocusDay {
  date: DateStr;
  minutes: number;
  count: number;
}

/** Every day in [from, to] with its finished focus time. */
export function focusByDay(sessions: readonly FocusSession[], from: DateStr, to: DateStr): FocusDay[] {
  const days = new Map(eachDay(from, to).map((date) => [date, { date, minutes: 0, count: 0 }]));
  for (const s of sessions.filter(inDays(from, to))) {
    const day = days.get(s.date);
    if (day) {
      day.minutes += toMinutes(s.focusedMs);
      day.count += 1;
    }
  }
  return [...days.values()];
}

export interface FocusWeek {
  /** The Monday that starts the week. */
  week: DateStr;
  minutes: number;
  count: number;
}

/** Every week (Monday first) touching [from, to], counting only days inside it. */
export function focusByWeek(sessions: readonly FocusSession[], from: DateStr, to: DateStr): FocusWeek[] {
  const weeks: FocusWeek[] = [];
  for (let week = startOfWeek(from); week <= to; week = addDays(week, 7)) weeks.push({ week, minutes: 0, count: 0 });
  for (const s of sessions.filter(inDays(from, to))) {
    const entry = weeks.find((w) => w.week === startOfWeek(s.date));
    if (entry) {
      entry.minutes += toMinutes(s.focusedMs);
      entry.count += 1;
    }
  }
  return weeks;
}

/**
 * Finished focus minutes by local hour of day (0–23). A session that spans
 * hours is split across them in proportion to its wall-clock time.
 */
export function focusByHour(sessions: readonly FocusSession[], from: DateStr, to: DateStr): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const s of sessions.filter(inDays(from, to))) {
    const span = s.endedAt - s.startedAt;
    if (span <= 0) continue;
    for (let t = s.startedAt; t < s.endedAt; ) {
      const d = new Date(t);
      const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const end = Math.min(s.endedAt, nextHour);
      hours[d.getHours()]! += toMinutes(((end - t) / span) * s.focusedMs);
      t = end;
    }
  }
  return hours;
}

export interface FocusSummary {
  minutes: number;
  pomodoros: number;
  abandoned: number;
  /** Days in the range with at least one finished pomodoro. */
  activeDays: number;
  /** Hour of day (0–23) with the most focus; null when there is none. */
  topHour: number | null;
}

export function summarizeFocus(sessions: readonly FocusSession[], from: DateStr, to: DateStr): FocusSummary {
  const finished = sessions.filter(inDays(from, to));
  const hours = focusByHour(sessions, from, to);
  const top = hours.reduce((best, minutes, hour) => (minutes > (hours[best] ?? 0) ? hour : best), 0);
  return {
    minutes: finished.reduce((sum, s) => sum + toMinutes(s.focusedMs), 0),
    pomodoros: finished.length,
    abandoned: sessions.filter((s) => s.deletedAt === null && s.status === 'abandoned' && s.date >= from && s.date <= to).length,
    activeDays: new Set(finished.map((s) => s.date)).size,
    topHour: (hours[top] ?? 0) > 0 ? top : null,
  };
}
