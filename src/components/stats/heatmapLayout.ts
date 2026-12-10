import { firstOfMonth, type DateStr } from '../../lib/dates';

/** Left band for the weekday labels. */
export const HEAT_GUTTER = 18;
/** Top band for the month labels. */
export const HEAT_TOP = 16;
/** Surface gap between cells. */
export const HEAT_GAP = 2;
/** A year of weeks, the current one included. */
export const HEAT_MAX_WEEKS = 53;
/** Cells stay at least 9px (11px with the gap) and at most 14px. */
const MIN_PITCH = 11;
const MAX_PITCH = 16;

export interface HeatLayout {
  /** Week columns that fit. */
  weeks: number;
  /** Cell size plus the gap, in whole pixels so edges stay crisp. */
  pitch: number;
  cell: number;
}

/** As many weeks as fit `width` (a year on a desktop card, a few months on a phone). */
export function heatmapLayout(width: number): HeatLayout {
  const avail = Math.max(0, width - HEAT_GUTTER);
  const weeks = Math.max(1, Math.min(HEAT_MAX_WEEKS, Math.floor(avail / MIN_PITCH)));
  const pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, Math.floor(avail / weeks)));
  return { weeks, pitch, cell: pitch - HEAT_GAP };
}

export interface MonthLabel {
  column: number;
  /** First day of the month. */
  month: DateStr;
}

/**
 * A month label over each column whose Monday falls in a new month. The
 * leftmost column always starts one; it keeps its label only when the next
 * label is at least `minGap` columns away, so the two never overlap.
 */
export function monthLabels(columnStarts: readonly DateStr[], minGap = 3): MonthLabel[] {
  const labels: MonthLabel[] = [];
  columnStarts.forEach((start, column) => {
    const month = firstOfMonth(start);
    if (column === 0 || month !== firstOfMonth(columnStarts[column - 1]!)) labels.push({ column, month });
  });
  const [first, second] = labels;
  if (first && second && second.column - first.column < minGap) labels.shift();
  return labels;
}
