import { addDays, isDateStr, weekdayIndex, type DateStr } from '../lib/dates';
import type { DomainErrorCode } from './errors';
import type { SyncFields } from './types';

/** Local wall-clock time, 24-hour `HH:MM`. */
export type TimeStr = string;

export type SleepQuality = 1 | 2 | 3 | 4 | 5;
export const SLEEP_QUALITIES: readonly SleepQuality[] = [1, 2, 3, 4, 5];

/**
 * One night's sleep. The id is the night's date (SPEC §2: falling asleep
 * before 18:00 still belongs to the previous night), so each night has one
 * record and two devices never duplicate it. The duration is derived.
 */
export interface SleepRecord extends SyncFields {
  id: DateStr;
  night: DateStr;
  bedtime: TimeStr;
  wake: TimeStr;
  quality: SleepQuality;
  note: string;
  /** `on-time`: last night, recorded the next day (+2 fish); `backfill`: an older night (no fish). */
  source: 'on-time' | 'backfill';
}

export interface SleepGoal {
  /** Asleep no later than this counts as early (SPEC §5, default 00:30). */
  bedtime: TimeStr;
  /** Target sleep length in minutes (default 8 hours). */
  minutes: number;
}

export const DEFAULT_SLEEP_GOAL: SleepGoal = { bedtime: '00:30', minutes: 8 * 60 };
export const SLEEP_FISH = 2;
export const SLEEP_NOTE_MAX = 200;
/** Longer than this is almost certainly a typo in one of the times. */
export const MAX_SLEEP_MINUTES = 18 * 60;
export const GOAL_MINUTES_MIN = 4 * 60;
export const GOAL_MINUTES_MAX = 12 * 60;
/** Regularity: asleep within this many minutes of the goal bedtime (SPEC §5). */
export const REGULAR_WINDOW = 30;

const DAY = 24 * 60;
/** Nights run from 18:00 to 18:00 the next day (SPEC §2). */
const EVENING = 18 * 60;

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isTimeStr = (value: unknown): value is TimeStr => typeof value === 'string' && TIME_RE.test(value);

export function toMinutes(time: TimeStr): number {
  const match = TIME_RE.exec(time);
  if (!match) throw new Error(`Invalid time: ${time}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Clock time for a minute count, wrapping around midnight. */
export function fromMinutes(minutes: number): TimeStr {
  const m = ((Math.round(minutes) % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Minutes since 18:00 on the night's date: 23:30 → 330, 00:30 → 390, 17:59 → 1439. */
export function eveningOffset(time: TimeStr): number {
  return (toMinutes(time) - EVENING + DAY) % DAY;
}

/** Clock time for an evening offset (the inverse of `eveningOffset`). */
export const offsetToTime = (offset: number): TimeStr => fromMinutes(EVENING + offset);

/** The night a moment of falling asleep belongs to (SPEC §2). */
export function nightOf(date: DateStr, bedtime: TimeStr): DateStr {
  return toMinutes(bedtime) < EVENING ? addDays(date, -1) : date;
}

/** Calendar date of falling asleep, for a night and its bedtime. */
export function bedDate(night: DateStr, bedtime: TimeStr): DateStr {
  return toMinutes(bedtime) < EVENING ? addDays(night, 1) : night;
}

/** Minutes asleep: waking is the first time the clock shows `wake` after `bedtime`. */
export function sleepMinutes(bedtime: TimeStr, wake: TimeStr): number {
  return (toMinutes(wake) - toMinutes(bedtime) + DAY) % DAY;
}

/** Asleep no later than the goal, both counted from 18:00 (so 23:50 beats 00:30). */
export function isEarlyBedtime(bedtime: TimeStr, goalBedtime: TimeStr): boolean {
  return eveningOffset(bedtime) <= eveningOffset(goalBedtime);
}

/** The only night that still earns fish: the one that ended this morning. */
export const lastNight = (today: DateStr): DateStr => addDays(today, -1);

export function sleepSourceFor(night: DateStr, today: DateStr): SleepRecord['source'] {
  return night === lastNight(today) ? 'on-time' : 'backfill';
}

/** The habit fields the 早睡 rules read. */
interface SleepHabitLike {
  autoCheck: 'sleep' | 'focus' | null;
  createdAt: number;
  deletedAt: number | null;
  archivedAt: number | null;
}

/**
 * Which habit a sleep save marks: the oldest live, unarchived 早睡 habit;
 * 'create' when none was ever made (the first record makes it); null once
 * the user deleted or archived it (it is not made again).
 */
export function sleepHabitTarget<H extends SleepHabitLike>(habits: readonly H[]): H | 'create' | null {
  const own = habits.filter((h) => h.autoCheck === 'sleep').sort((a, b) => a.createdAt - b.createdAt);
  if (own.length === 0) return 'create';
  return own.find((h) => h.deletedAt === null && h.archivedAt === null) ?? null;
}

export interface SleepInput {
  night: DateStr;
  bedtime: TimeStr;
  wake: TimeStr;
  quality: number;
  note: string;
}

export function validateSleep(input: SleepInput, today: DateStr): DomainErrorCode | null {
  // Tonight is not over yet, and the future cannot be recorded.
  if (!isDateStr(input.night) || input.night > lastNight(today)) return 'sleep-night';
  if (!isTimeStr(input.bedtime) || !isTimeStr(input.wake)) return 'sleep-time';
  const minutes = sleepMinutes(input.bedtime, input.wake);
  if (minutes === 0) return 'sleep-zero';
  if (minutes > MAX_SLEEP_MINUTES) return 'sleep-too-long';
  if (!SLEEP_QUALITIES.includes(input.quality as SleepQuality)) return 'sleep-quality';
  if ([...input.note.trim()].length > SLEEP_NOTE_MAX) return 'sleep-note-too-long';
  return null;
}

/** Form starting values: the night's own record, else the latest night's times, else the goal. */
export function sleepFormDefaults(
  night: DateStr,
  own: SleepRecord | undefined,
  latest: SleepRecord | undefined,
  goal: SleepGoal,
): SleepInput {
  if (own) return { night, bedtime: own.bedtime, wake: own.wake, quality: own.quality, note: own.note };
  if (latest) return { night, bedtime: latest.bedtime, wake: latest.wake, quality: 3, note: '' };
  return { night, bedtime: goal.bedtime, wake: fromMinutes(toMinutes(goal.bedtime) + goal.minutes), quality: 3, note: '' };
}

export const isGoalMinutes = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= GOAL_MINUTES_MIN && value <= GOAL_MINUTES_MAX;

/** Read a stored goal, falling back to the defaults field by field. */
export function parseSleepGoal(value: unknown): SleepGoal {
  const v = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    bedtime: isTimeStr(v.bedtime) ? v.bedtime : DEFAULT_SLEEP_GOAL.bedtime,
    minutes: isGoalMinutes(v.minutes) ? v.minutes : DEFAULT_SLEEP_GOAL.minutes,
  };
}

// ── Statistics (SPEC §5 charts) ────────────────────────────────────────────

export type SleepRange = 7 | 30 | 90 | 'all';
export const SLEEP_RANGES: readonly SleepRange[] = [7, 30, 90, 'all'];

const byNight = (a: SleepRecord, b: SleepRecord) => (a.night < b.night ? -1 : a.night > b.night ? 1 : 0);

/** Live records from the last `range` nights, oldest first. */
export function recordsInRange(records: readonly SleepRecord[], range: SleepRange, today: DateStr): SleepRecord[] {
  const from = range === 'all' ? null : addDays(today, -range);
  return records.filter((r) => r.deletedAt === null && (from === null || r.night >= from)).sort(byNight);
}

export interface NightPoint {
  night: DateStr;
  minutes: number;
  /** Minutes after 18:00 on the night's date. */
  bedOffset: number;
  /** `bedOffset + minutes`; can pass 24 h for very late sleepers. */
  wakeOffset: number;
  quality: SleepQuality;
}

export function toPoint(r: SleepRecord): NightPoint {
  const minutes = sleepMinutes(r.bedtime, r.wake);
  const bedOffset = eveningOffset(r.bedtime);
  return { night: r.night, minutes, bedOffset, wakeOffset: bedOffset + minutes, quality: r.quality };
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;

export interface SleepSummary {
  nights: number;
  avgMinutes: number | null;
  avgBedOffset: number | null;
  avgWakeOffset: number | null;
  avgQuality: number | null;
  /** Share of nights asleep within ±30 min of the goal bedtime. */
  regularity: number | null;
  /** Share of nights asleep no later than the goal bedtime. */
  earlyRate: number | null;
  /** Σ(goal − slept) over the nights; positive means sleep is owed. */
  debtMinutes: number;
}

export function summarizeSleep(records: readonly SleepRecord[], goal: SleepGoal): SleepSummary {
  const points = records.map(toPoint);
  const goalOffset = eveningOffset(goal.bedtime);
  const share = (test: (p: NightPoint) => boolean) =>
    points.length === 0 ? null : points.filter(test).length / points.length;
  return {
    nights: points.length,
    avgMinutes: mean(points.map((p) => p.minutes)),
    avgBedOffset: mean(points.map((p) => p.bedOffset)),
    avgWakeOffset: mean(points.map((p) => p.wakeOffset)),
    avgQuality: mean(points.map((p) => p.quality)),
    regularity: share((p) => Math.abs(p.bedOffset - goalOffset) <= REGULAR_WINDOW),
    earlyRate: share((p) => p.bedOffset <= goalOffset),
    debtMinutes: points.reduce((sum, p) => sum + goal.minutes - p.minutes, 0),
  };
}

/** Average minutes slept per weekday of the night, Monday night first; null without data. */
export function weekdayAverages(records: readonly SleepRecord[]): (number | null)[] {
  const buckets: number[][] = Array.from({ length: 7 }, () => []);
  for (const r of records) buckets[weekdayIndex(r.night)]?.push(toPoint(r).minutes);
  return buckets.map(mean);
}

/** Running sleep debt after each recorded night. Unrecorded nights are unknown, so they are skipped. */
export function debtSeries(records: readonly SleepRecord[], goalMinutes: number): { night: DateStr; debt: number }[] {
  let debt = 0;
  return [...records].sort(byNight).map((r) => {
    debt += goalMinutes - toPoint(r).minutes;
    return { night: r.night, debt };
  });
}

/** Nights per `bin`-minute bucket, from the shortest night's bucket to the longest's (empty buckets kept). */
export function durationHistogram(records: readonly SleepRecord[], bin = 30): { from: number; count: number }[] {
  const minutes = records.map((r) => toPoint(r).minutes);
  if (minutes.length === 0) return [];
  const first = Math.floor(Math.min(...minutes) / bin) * bin;
  const last = Math.floor(Math.max(...minutes) / bin) * bin;
  const bins = Array.from({ length: (last - first) / bin + 1 }, (_, i) => ({ from: first + i * bin, count: 0 }));
  for (const m of minutes) {
    const b = bins[Math.floor((m - first) / bin)];
    if (b) b.count += 1;
  }
  return bins;
}

/** Average minutes per calendar month of the night (`YYYY-MM`), oldest first. */
export function monthlyAverages(records: readonly SleepRecord[]): { month: string; minutes: number; nights: number }[] {
  const months = new Map<string, number[]>();
  for (const r of [...records].sort(byNight)) {
    const key = r.night.slice(0, 7);
    let list = months.get(key);
    if (!list) months.set(key, (list = []));
    list.push(toPoint(r).minutes);
  }
  return [...months].map(([month, list]) => ({ month, minutes: mean(list) ?? 0, nights: list.length }));
}
