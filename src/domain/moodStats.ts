import { addDays, eachDay, type DateStr } from '../lib/dates';
import { MOOD_TAGS, type JournalEntry, type MoodLevel, type MoodTag } from './journal';

export type MoodRange = 30 | 90 | 'all';
export const MOOD_RANGES: readonly MoodRange[] = [30, 90, 'all'];

/** Fewer days than this on either side of a comparison says nothing yet. */
export const MIN_SPLIT_DAYS = 3;

type MoodEntry = Pick<JournalEntry, 'date' | 'mood' | 'tags'>;

/** Entries from the last `range` days (today included), oldest first. */
export function entriesInRange<T extends MoodEntry>(entries: readonly T[], range: MoodRange, today: DateStr): T[] {
  const from = range === 'all' ? '' : addDays(today, -(range - 1));
  return entries.filter((e) => e.date >= from && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
}

export interface MoodPoint {
  date: DateStr;
  mood: MoodLevel | null;
}

/** One point per day from `first` to `last`; days without a mood are null (gaps in the line). */
export function moodSeries(entries: readonly MoodEntry[], first: DateStr, last: DateStr): MoodPoint[] {
  const byDate = new Map(entries.map((e) => [e.date, e.mood]));
  return eachDay(first, last).map((date) => ({ date, mood: byDate.get(date) ?? null }));
}

const mean = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;

export const averageMood = (entries: readonly MoodEntry[]): number | null =>
  mean(entries.flatMap((e) => (e.mood === null ? [] : [e.mood])));

/** Days with each mood, index 0 = mood 1. */
export function countMoods(entries: readonly MoodEntry[]): number[] {
  const counts = [0, 0, 0, 0, 0];
  for (const e of entries) if (e.mood !== null) counts[e.mood - 1] = (counts[e.mood - 1] ?? 0) + 1;
  return counts;
}

export interface TagStat {
  tag: MoodTag;
  count: number;
  /** Average mood on the days with this feeling (null when none of them had a mood). */
  average: number | null;
}

/** Feelings that came up, most often first (ties keep the list order). */
export function tagStats(entries: readonly MoodEntry[]): TagStat[] {
  return MOOD_TAGS.map((tag) => {
    const days = entries.filter((e) => e.tags.includes(tag));
    return { tag, count: days.length, average: averageMood(days) };
  })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);
}

export interface MoodSplit {
  yes: { average: number; days: number };
  no: { average: number; days: number };
  /** yes − no: how much higher the mood ran on the "yes" days. */
  difference: number;
}

/**
 * Average mood on days that did something versus days that didn't. `side`
 * returns true / false, or null to leave a day out (say, no sleep logged).
 * Null when either side has fewer than `MIN_SPLIT_DAYS` days.
 */
export function moodSplit(entries: readonly MoodEntry[], side: (date: DateStr) => boolean | null): MoodSplit | null {
  const yes: number[] = [];
  const no: number[] = [];
  for (const e of entries) {
    if (e.mood === null) continue;
    const s = side(e.date);
    if (s === true) yes.push(e.mood);
    else if (s === false) no.push(e.mood);
  }
  if (yes.length < MIN_SPLIT_DAYS || no.length < MIN_SPLIT_DAYS) return null;
  const y = mean(yes)!;
  const n = mean(no)!;
  return { yes: { average: y, days: yes.length }, no: { average: n, days: no.length }, difference: y - n };
}
