import { useMemo } from 'react';
import { heatmapWeeks, heatStatus, type HeatStatus } from '../../domain/stats';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n, type MessageKey, type Translate } from '../../i18n';
import { addDays, type DateStr } from '../../lib/dates';
import { Chart, makePlot } from '../charts/Chart';
import type { DataTableProps } from '../charts/DataTable';
import { HEAT_GUTTER, HEAT_TOP, heatmapLayout, monthLabels } from './heatmapLayout';

/** Any Monday: weekday names come from the locale's own formatter. */
const A_MONDAY = '2024-01-01';
/** Rough width of a month label ("12月", "Sep") at 11px, for keeping labels apart. */
const MONTH_LABEL_WIDTH = 26;

const STATUS_LABEL: Record<HeatStatus, MessageKey> = {
  done: 'legend.done',
  backfill: 'legend.backfill',
  missed: 'legend.missed',
  open: 'legend.open',
  none: 'day.beforeStart',
};

type HeatHabit = Pick<Habit, 'startDate' | 'nextDayConfirm'>;

interface HeatmapProps {
  habit: HeatHabit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  today: DateStr;
  width: number;
  /** Accessible name. */
  label: string;
}

/**
 * GitHub-style heatmap of one habit: weeks as columns, Monday on top, in the
 * habit's own color (`--hc`, set by a parent). Filled = done, hollow =
 * backfilled (SPEC §9), gray = missed, outlined = still open; faint cells
 * come before the habit started. As many weeks as fit, up to a year.
 */
export function Heatmap({ habit, days, today, width, label }: HeatmapProps) {
  const { t, fmt } = useI18n();
  const { weeks, pitch, cell } = heatmapLayout(width);
  const columns = useMemo(() => heatmapWeeks(habit, days, today, weeks), [habit, days, today, weeks]);
  // Days after today are not drawn; they only ever trail the last column, so index i stays at column ⌊i/7⌋, row i%7.
  const items = useMemo(() => columns.flat().filter((c) => c.date <= today), [columns, today]);
  const plot = makePlot(width, 7 * pitch - (pitch - cell), { top: HEAT_TOP, right: 0, bottom: 0, left: HEAT_GUTTER });
  const left = (i: number) => plot.left + Math.floor(i / 7) * pitch;
  const top = (i: number) => plot.top + (i % 7) * pitch;

  // Month labels left to right; one that would run off the edge hugs it, one that would collide is skipped.
  const months: { key: string; x: number; anchor: 'start' | 'end'; text: string }[] = [];
  let lastEnd = -Infinity;
  for (const { column, month } of monthLabels(columns.map((col) => col[0]!.date))) {
    let x = plot.left + column * pitch;
    let anchor: 'start' | 'end' = 'start';
    if (x + MONTH_LABEL_WIDTH > plot.outerWidth) {
      x = plot.outerWidth;
      anchor = 'end';
    }
    const start = anchor === 'start' ? x : x - MONTH_LABEL_WIDTH;
    if (start < lastEnd + 4) continue;
    months.push({ key: month, x, anchor, text: fmt.monthShort(month) });
    lastEnd = start + MONTH_LABEL_WIDTH;
  }

  // Static layer: drawn once per data or size change, not on every pointer move.
  const grid = (
    <g>
      {months.map((m) => (
        <text key={m.key} x={m.x} y={HEAT_TOP - 5} textAnchor={m.anchor} className="chart-tick">
          {m.text}
        </text>
      ))}
      {[0, 2, 4].map((row) => (
        <text key={row} x={HEAT_GUTTER - 6} y={plot.top + row * pitch + cell / 2} dy="0.32em" textAnchor="end" className="chart-tick">
          {fmt.weekdayNarrow(addDays(A_MONDAY, row))}
        </text>
      ))}
      {items.map((c, i) => (
        <HeatMark key={c.date} x={left(i)} y={top(i)} size={cell} status={c.status} />
      ))}
    </g>
  );

  return (
    <Chart
      plot={plot}
      label={label}
      count={items.length}
      xOf={(i) => left(i) + cell / 2}
      pick={(x, y) => {
        const column = Math.floor((x - plot.left) / pitch);
        const row = Math.floor((y - plot.top) / pitch);
        if (column < 0 || column >= weeks || row < 0 || row > 6) return null;
        const i = column * 7 + row;
        return i < items.length ? i : null;
      }}
      anchorOf={(i) => ({ x: left(i) + cell / 2, y: top(i) + cell / 2 })}
      tip={(i) => {
        const c = items[i]!;
        return { title: `${fmt.long(c.date)} ${fmt.weekdayShort(c.date)}`, rows: [{ value: t(STATUS_LABEL[c.status]) }] };
      }}
      yTicks={[]}
      xTicks={[]}
      under={grid}
    >
      {(active) =>
        active === null ? null : (
          <rect
            x={left(active) - 1.5}
            y={top(active) - 1.5}
            width={cell + 3}
            height={cell + 3}
            rx={3}
            fill="none"
            stroke="var(--ink)"
            strokeWidth={1.5}
          />
        )
      }
    </Chart>
  );
}

function HeatMark({ x, y, size, status }: { x: number; y: number; size: number; status: HeatStatus }) {
  switch (status) {
    case 'done':
      return <rect x={x} y={y} width={size} height={size} rx={2} fill="var(--hc)" />;
    case 'backfill':
      // A 2px ring inside the cell, like the calendar's hollow day.
      return <rect x={x + 1} y={y + 1} width={size - 2} height={size - 2} rx={1.5} fill="none" stroke="var(--hc)" strokeWidth={2} />;
    case 'missed':
      return <rect x={x} y={y} width={size} height={size} rx={2} fill="var(--surface-3)" />;
    case 'open':
      return <rect x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} rx={2} fill="none" stroke="var(--ink-3)" strokeWidth={1} />;
    case 'none':
      return <rect x={x} y={y} width={size} height={size} rx={2} fill="var(--surface-2)" />;
  }
}

/** Key to the heatmap's cells, in the habit's color (`--hc`, set by a parent). */
export function HeatLegend({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  const items: { key: MessageKey; swatch: string }[] = [
    { key: 'legend.done', swatch: 'bg-[var(--hc)]' },
    { key: 'legend.backfill', swatch: 'shadow-[inset_0_0_0_2px_var(--hc)]' },
    { key: 'legend.missed', swatch: 'bg-surface-3' },
    { key: 'legend.open', swatch: 'shadow-[inset_0_0_0_1px_var(--ink-3)]' },
  ];
  return (
    <ul className={`flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-ink-3 ${className}`}>
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <span aria-hidden className={`inline-block size-[9px] rounded-[2px] ${item.swatch}`} />
          {t(item.key)}
        </li>
      ))}
    </ul>
  );
}

/** Table twin of a heatmap: the last 365 days since the start, newest first. */
export function heatTable(
  habit: HeatHabit,
  days: ReadonlyMap<DateStr, CompletionSource>,
  today: DateStr,
  t: Translate,
  fmt: { long: (d: DateStr) => string },
): Omit<DataTableProps, 'caption'> {
  const from = addDays(today, -364) > habit.startDate ? addDays(today, -364) : habit.startDate;
  const rows: string[][] = [];
  for (let d = today; d >= from; d = addDays(d, -1)) rows.push([fmt.long(d), t(STATUS_LABEL[heatStatus(habit, days, d, today)])]);
  return { columns: [t('heat.date'), t('heat.status')], rows };
}
