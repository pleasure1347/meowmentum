/**
 * Calendar-date helpers. A `DateStr` is a local calendar date formatted
 * `YYYY-MM-DD`; lexicographic order equals chronological order, so plain
 * string comparison (`a < b`) is safe.
 *
 * Arithmetic runs on UTC epoch days so daylight-saving shifts can never
 * produce a 23- or 25-hour "day".
 */
export type DateStr = string;

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad2 = (n: number) => String(n).padStart(2, '0');

export function parts(s: DateStr): { year: number; month: number; day: number } {
  const m = DATE_RE.exec(s);
  if (!m) throw new RangeError(`Invalid date string: ${s}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function daysInMonth(year: number, month: number): number {
  // Day 0 of the following month is the last day of `month` (1-based).
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isDateStr(value: unknown): value is DateStr {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const { year, month, day } = parts(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** The local calendar date of `date` (device time zone). */
export function toDateStr(date: Date): DateStr {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toUtcMs(s: DateStr): number {
  const { year, month, day } = parts(s);
  return Date.UTC(year, month - 1, day);
}

function fromUtcMs(ms: number): DateStr {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function addDays(s: DateStr, n: number): DateStr {
  return fromUtcMs(toUtcMs(s) + n * DAY_MS);
}

/** Whole days from `b` to `a` (positive when `a` is later). */
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS);
}

/** Monday = 0 … Sunday = 6 (weeks start on Monday). */
export function weekdayIndex(s: DateStr): number {
  return (new Date(toUtcMs(s)).getUTCDay() + 6) % 7;
}

export function startOfWeek(s: DateStr): DateStr {
  return addDays(s, -weekdayIndex(s));
}

export function firstOfMonth(s: DateStr): DateStr {
  return `${s.slice(0, 7)}-01`;
}

/** First day of the month `n` months after the month containing `s`. */
export function addMonths(s: DateStr, n: number): DateStr {
  const { year, month } = parts(s);
  const index = year * 12 + (month - 1) + n;
  const y = Math.floor(index / 12);
  const m = index - y * 12 + 1;
  return `${y}-${pad2(m)}-01`;
}

/** Every date in [from, to], inclusive; empty when from > to. */
export function eachDay(from: DateStr, to: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * Month grid for a calendar view: weeks start on Monday; cells outside the
 * month are `null` so every row has exactly 7 cells.
 */
export function monthGrid(anyDayInMonth: DateStr): (DateStr | null)[][] {
  const first = firstOfMonth(anyDayInMonth);
  const { year, month } = parts(first);
  const total = daysInMonth(year, month);
  const cells: (DateStr | null)[] = Array.from({ length: weekdayIndex(first) }, () => null);
  for (let day = 1; day <= total; day++) cells.push(`${year}-${pad2(month)}-${pad2(day)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DateStr | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Milliseconds from `now` until the next local midnight. */
export function msUntilNextMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Local noon of the date: a safe anchor for `Intl` formatting. */
export function toLocalNoon(s: DateStr): Date {
  const { year, month, day } = parts(s);
  return new Date(year, month - 1, day, 12);
}
