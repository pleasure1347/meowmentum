import { addDays, type DateStr } from '../lib/dates';

/** Daily check-in rewards (SPEC §4 and the phase 3 notes). */
export const CHECKIN_FISH = 10;
export const WEEK_FISH = 30;
export const MONTH_FISH = 100;

export const CLOVER_BASE = 0.05;
export const CLOVER_STEP = 0.005;
export const CLOVER_MAX = 0.2;

/**
 * Fish for the check-in that makes the streak `streakDay` long. Every 30th
 * day pays 100 and every other 7th day 30, instead of the usual 10.
 */
export function checkInReward(streakDay: number): number {
  if (streakDay > 0 && streakDay % 30 === 0) return MONTH_FISH;
  if (streakDay > 0 && streakDay % 7 === 0) return WEEK_FISH;
  return CHECKIN_FISH;
}

/** Clover drop chance for the check-in that makes the streak `streakDay` long. */
export function cloverChance(streakDay: number): number {
  const chance = CLOVER_BASE + CLOVER_STEP * (Math.max(1, streakDay) - 1);
  return Math.min(CLOVER_MAX, Math.round(chance * 1000) / 1000);
}

/** Length of the run of consecutive checked-in days ending on `end` (0 if `end` is missing). */
function runEndingOn(days: ReadonlySet<DateStr>, end: DateStr): number {
  let count = 0;
  for (let d = end; days.has(d); d = addDays(d, -1)) count++;
  return count;
}

/** Current check-in streak. Today not checked in yet doesn't break it: the day is still open. */
export function checkInStreak(days: ReadonlySet<DateStr>, today: DateStr): number {
  return days.has(today) ? runEndingOn(days, today) : runEndingOn(days, addDays(today, -1));
}

/** The streak length today's check-in would make (or made). */
export function streakDayFor(days: ReadonlySet<DateStr>, today: DateStr): number {
  return runEndingOn(days, addDays(today, -1)) + 1;
}

/**
 * The missed days right before the current run (or before today, if today is
 * not checked in yet), back to the previous check-in. Filling them with cards
 * joins the two runs. Empty when nothing is missed or there was never a
 * check-in before the gap.
 */
export function missedGap(days: ReadonlySet<DateStr>, today: DateStr): DateStr[] {
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) cursor = addDays(cursor, -1);
  const earlier = [...days].filter((d) => d < cursor);
  if (earlier.length === 0) return [];
  const previous = earlier.reduce((a, b) => (a > b ? a : b));
  const gap: DateStr[] = [];
  for (let d = cursor; d > previous; d = addDays(d, -1)) gap.push(d);
  return gap.reverse();
}
