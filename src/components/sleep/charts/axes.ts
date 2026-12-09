import { addDays, diffDays, type DateStr } from '../../../lib/dates';
import type { Plot, Tick } from '../../charts/Chart';
import { pickStep, spreadIndexes, ticks } from '../../charts/scale';
import { formatHours } from '../format';

/** Tick steps for minute values: whole hours and up. */
export const HOUR_STEPS = [60, 120, 180, 240, 360, 720, 1440, 2880, 7200, 14400] as const;
/** Tick steps for counts of nights. */
export const COUNT_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000] as const;

export const hoursText = (minutes: number) => `${formatHours(minutes)}h`;

/** Signed hours with a true minus sign: 90 → "1.5h", −90 → "−1.5h", 0 → "0". */
export const signedHours = (minutes: number) =>
  Math.round(minutes / 6) === 0 ? '0' : minutes > 0 ? hoursText(minutes) : `−${hoursText(-minutes)}`;

/** Round a value range outwards to clean ticks, at most `maxTicks` intervals. */
export function niceDomain(lo: number, hi: number, steps: readonly number[], maxTicks = 4) {
  const step = pickStep(Math.max(hi - lo, steps[0] ?? 1), steps, maxTicks);
  const min = Math.floor(lo / step) * step;
  let max = Math.ceil(hi / step) * step;
  if (max <= min) max = min + step;
  return { min, max, step, values: ticks(min, max, step) };
}

/** Calendar x-axis: one slot per night from `first` to `last` inclusive, so unlogged nights stay visible as gaps. */
export function nightAxis(first: DateStr, last: DateStr, plot: Plot) {
  const days = Math.max(1, diffDays(last, first) + 1);
  const slot = plot.width / days;
  return { days, slot, x: (night: DateStr) => plot.left + (diffDays(night, first) + 0.5) * slot };
}

/** A few date labels spread along a night axis, both ends included. */
export function nightTicks(
  first: DateStr,
  days: number,
  x: (night: DateStr) => number,
  plot: Plot,
  label: (night: DateStr) => string,
): Tick[] {
  const count = Math.max(2, Math.min(7, Math.floor(plot.width / 72)));
  return spreadIndexes(days, count).map((i) => {
    const night = addDays(first, i);
    return { pos: x(night), label: label(night) };
  });
}

/** Split night-ordered items into runs of back-to-back nights; a line never bridges an unlogged night. */
export function consecutiveRuns<T extends { night: DateStr }>(items: readonly T[]): T[][] {
  const runs: T[][] = [];
  for (const item of items) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    if (run && prev && diffDays(item.night, prev.night) === 1) run.push(item);
    else runs.push([item]);
  }
  return runs;
}

export function linePath(points: readonly { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
}

/** Every `YYYY-MM` from the first month to the last, so empty months keep their slot. */
export function monthSpan(first: string, last: string): string[] {
  const out: string[] = [];
  let [y, m] = first.split('-').map(Number) as [number, number];
  const [ly, lm] = last.split('-').map(Number) as [number, number];
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}
