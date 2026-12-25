import { useState } from 'react';
import { Link } from 'react-router';
import { useFocusSessions, usePlanClasses, usePlanTasks } from '../../../db/DbContext';
import { EstimateCard, TimeSpentCard, TopTasksCard } from './PlanTimeCharts';
import { isTask } from '../../../domain/planner';
import {
  doneMinutesByHour,
  estimateStats,
  focusMinutesByTask,
  gridLevel,
  PLAN_RANGES,
  planDays,
  planGrid,
  planOutcomes,
  rangeStart,
  summarizePlan,
  timeSpent,
  topTasks,
  weekdayPlan,
  type GridCell,
  type Outcomes,
  type PlanDay,
  type PlanRange,
  type WeekdayPlan,
} from '../../../domain/planStats';
import { useI18n } from '../../../i18n';
import { addDays } from '../../../lib/dates';
import { useToday } from '../../../lib/today';
import { BarChart } from '../../charts/BarChart';
import { Chart, makePlot, type Plot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { RangeFilter } from '../../charts/RangeFilter';
import { barPath, barWidthFor, linear, niceDomain, spreadIndexes } from '../../charts/scale';
import { minutesText } from '../../focus/format';
import { formatHours } from '../../sleep/format';
import { minuteDomain, minuteTick } from '../../focus/charts/minutes';
import { StatTile } from '../../habit/StatTile';

/** Any Monday, for weekday names. */
const A_MONDAY = '2026-12-21';

function spreadTicks(count: number, plot: Plot, slot: number, label: (i: number) => string) {
  const n = Math.max(2, Math.min(7, Math.floor(plot.width / 72)));
  return spreadIndexes(count, n).map((i) => ({ pos: plot.left + (i + 0.5) * slot, label: label(i) }));
}

/**
 * Planner stats (SPEC §5c), between the habits and mood on the Stats page.
 * A day with nothing planned is never a miss: rates count planned tasks only,
 * empty days stay blank, and there is no planner streak to break.
 */
export function PlanStatsSection() {
  const tasks = usePlanTasks();
  const classes = usePlanClasses();
  const sessions = useFocusSessions();
  const today = useToday();
  const { t, fmt } = useI18n();
  const [range, setRange] = useState<PlanRange>(30);
  if (tasks === undefined || classes === undefined || sessions === undefined) return null;
  const focus = focusMinutesByTask(sessions);

  const any = tasks.some(isTask);
  const from = rangeStart(range, today);
  const days = planDays(tasks, from, today);
  const summary = summarizePlan(days);

  return (
    <section aria-labelledby="plan-stats" className="mt-8 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <h2 id="plan-stats" className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">
          {t('planStats.label')}
        </h2>
        {any ? <RangeFilter ranges={PLAN_RANGES} value={range} onChange={setRange} /> : null}
      </div>

      {!any ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
          <p className="text-sm text-ink-2">{t('planStats.empty')}</p>
          <Link to="/" className="mt-3 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
            {t('planStats.emptyAction')}
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile
              label={t('planStats.rate')}
              value={summary.rate === null ? '—' : fmt.percent(summary.rate)}
              hint={t('planStats.rateHint', { done: summary.done, planned: summary.planned })}
            />
            <StatTile label={t('planStats.done')} value={summary.done} unit={t('planStats.unit')} />
            <StatTile label={t('planStats.time')} value={formatHours(summary.doneMinutes)} unit={t('planStats.hoursUnit')} hint={t('planStats.timeHint')} />
            <StatTile
              label={t('planStats.days')}
              value={summary.doneDays}
              unit={t('pinned.unit')}
              hint={t('planStats.daysHint', { n: summary.plannedDays })}
            />
          </div>
          <DailyPlanChart days={days} />
          <ActivityGrid cells={planGrid(tasks, today)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <WeekdayChart rows={weekdayPlan(days)} />
            <HourChart hours={doneMinutesByHour(tasks, from, today)} />
          </div>
          <EstimateCard stats={estimateStats(tasks, from, today, focus)} />
          <TimeSpentCard days={timeSpent(tasks, classes, from, today, today, focus)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TopTasksCard rows={topTasks(tasks, from, today, 5, focus)} />
            <OutcomeCard outcomes={planOutcomes(tasks, from, today, today)} />
          </div>
        </>
      )}
    </section>
  );
}

/** Planned and done each day: the planned count as a pale column, the done part solid inside it. */
function DailyPlanChart({ days }: { days: readonly PlanDay[] }) {
  const { t, fmt } = useI18n();
  return (
    <ChartCard
      title={t('planStats.dailyTitle')}
      subtitle={t('planStats.dailySub')}
      meta={
        <span className="flex items-center gap-3 text-[12px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[var(--chart-series)] opacity-25" />
            {t('planStats.planned')}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[var(--chart-series)]" />
            {t('planStats.doneShort')}
          </span>
        </span>
      }
      table={() => ({
        columns: [t('planStats.date'), t('planStats.planned'), t('planStats.doneShort')],
        rows: days.filter((d) => d.planned > 0).map((d) => [fmt.monthDay(d.date), String(d.planned), String(d.done)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 140);
        const slot = plot.width / Math.max(1, days.length);
        const barWidth = barWidthFor(slot);
        const domain = niceDomain(0, Math.max(3, ...days.map((d) => d.planned)), [1, 2, 5, 10]);
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const band = Math.min(slot, 36);
        return (
          <Chart
            plot={plot}
            label={label}
            count={days.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(days[i]!.planned) })}
            tip={(i) => {
              const d = days[i]!;
              return {
                title: fmt.weekdayLong(d.date),
                rows:
                  d.planned === 0
                    ? [{ value: t('planStats.nothingPlanned') }]
                    : [{ key: 'series', value: t('planStats.doneOf', { done: d.done, planned: d.planned }) }],
              };
            }}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: String(v) }))}
            xTicks={spreadTicks(days.length, plot, slot, (i) => fmt.numericDate(days[i]!.date))}
            bandOf={(i) => ({ x: x(i) - band / 2, width: band })}
            seriesColor="var(--chart-series)"
          >
            {() =>
              days.map((d, i) =>
                d.planned > 0 ? (
                  <g key={d.date}>
                    <path d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(d.planned))} fill="var(--chart-series)" opacity={0.22} />
                    {d.done > 0 ? <path d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(d.done))} fill="var(--chart-series)" /> : null}
                  </g>
                ) : null,
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}

const LEVEL_FILL = ['', 'opacity-40', 'opacity-70', 'opacity-100'] as const;

/** About four months, a column per week: deeper for more done; a day planned but not done is just an outline, never red. */
function ActivityGrid({ cells }: { cells: GridCell[][] }) {
  const { t, fmt } = useI18n();
  const flat = cells.flat().filter((c) => !c.future);
  return (
    <ChartCard
      title={t('planStats.gridTitle')}
      subtitle={t('planStats.gridSub')}
      table={() => ({
        columns: [t('planStats.date'), t('planStats.planned'), t('planStats.doneShort')],
        rows: flat.filter((c) => c.planned > 0).map((c) => [fmt.monthDay(c.date), String(c.planned), String(c.done)]),
      })}
    >
      {() => (
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <div className="grid shrink-0 grid-rows-7 gap-[3px] text-[10px] leading-none text-ink-3">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <span key={d} className="flex h-full items-center">
                  {d % 2 === 0 ? fmt.weekdayNarrow(addDays(A_MONDAY, d)) : ''}
                </span>
              ))}
            </div>
            <div className="grid min-w-0 flex-1 gap-[3px]" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }} role="img" aria-label={t('planStats.gridTitle')}>
              {cells.map((week) => (
                <div key={week[0]!.date} className="grid grid-rows-7 gap-[3px]">
                  {week.map((c) => {
                    const level = gridLevel(c);
                    return (
                      <span
                        key={c.date}
                        title={c.future ? undefined : `${fmt.monthDay(c.date)} · ${c.planned === 0 ? t('planStats.nothingPlanned') : t('planStats.doneOf', { done: c.done, planned: c.planned })}`}
                        className={`aspect-square max-h-4 rounded-[3px] ${
                          c.future
                            ? ''
                            : level > 0
                              ? `bg-[var(--chart-series)] ${LEVEL_FILL[level]}`
                              : c.planned > 0
                                ? 'ring-1 ring-inset ring-line-strong'
                                : 'bg-surface-2'
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[11px] text-ink-3">
            <span>{t('planStats.gridLess')}</span>
            <span className="size-2.5 rounded-[2px] bg-surface-2" />
            <span className="size-2.5 rounded-[2px] bg-[var(--chart-series)] opacity-40" />
            <span className="size-2.5 rounded-[2px] bg-[var(--chart-series)] opacity-70" />
            <span className="size-2.5 rounded-[2px] bg-[var(--chart-series)]" />
            <span>{t('planStats.gridMore')}</span>
          </div>
        </div>
      )}
    </ChartCard>
  );
}

function WeekdayChart({ rows }: { rows: WeekdayPlan[] }) {
  const { t, fmt } = useI18n();
  const names = rows.map((_, i) => fmt.weekdayShort(addDays(A_MONDAY, i)));
  const narrow = rows.map((_, i) => fmt.weekdayNarrow(addDays(A_MONDAY, i)));
  const rate = (r: WeekdayPlan) => (r.planned === 0 ? null : r.done / r.planned);
  return (
    <BarChart
      title={t('planStats.weekdayTitle')}
      subtitle={t('planStats.weekdaySub')}
      bars={rows.map((r, i) => ({ key: String(i), value: rate(r) }))}
      table={() => ({
        columns: [t('planStats.weekday'), t('planStats.rate'), t('planStats.doneShort')],
        rows: rows.map((r, i) => [names[i]!, rate(r) === null ? '—' : fmt.percent(rate(r)!), t('planStats.doneOf', { done: r.done, planned: r.planned })]),
      })}
      domain={() => ({ max: 1, step: 0.5, values: [0, 0.5, 1] })}
      yTick={(v) => (v === 0 ? '0' : fmt.percent(v))}
      xTicks={(plot, slot) => (slot < 30 ? narrow : names).map((name, i) => ({ pos: plot.left + (i + 0.5) * slot, label: name }))}
      tip={(i) => {
        const r = rows[i]!;
        return r.planned === 0
          ? { title: names[i]!, rows: [{ value: t('planStats.nothingPlanned') }] }
          : { title: names[i]!, rows: [{ key: 'series', value: fmt.percent(rate(r)!), label: t('planStats.doneOf', { done: r.done, planned: r.planned }) }] };
      }}
      height={130}
    />
  );
}

const hourText = (h: number) => `${h}:00`;

function HourChart({ hours }: { hours: number[] }) {
  const { t } = useI18n();
  const span = (h: number) => `${hourText(h)}–${hourText(h + 1)}`;
  return (
    <BarChart
      title={t('planStats.hourTitle')}
      subtitle={t('planStats.hourSub')}
      bars={hours.map((m, h) => ({ key: String(h), value: m }))}
      table={() => ({
        columns: [t('planStats.hour'), t('planStats.minutes')],
        rows: hours.flatMap((m, h) => (m > 0 ? [[span(h), minutesText(t, m)]] : [])),
      })}
      domain={minuteDomain}
      yTick={(v, step) => minuteTick(v, step, (n) => t('focusChart.minTick', { n }))}
      xTicks={(plot, slot) => [0, 6, 12, 18, 24].map((h) => ({ pos: plot.left + h * slot, label: hourText(h) }))}
      tip={(h) => ({ title: span(h), rows: [{ key: 'series', value: minutesText(t, hours[h]!) }] })}
      height={130}
    />
  );
}

/** What became of the range's tasks, as one bar: done, dropped, left open, still ahead. */
function OutcomeCard({ outcomes }: { outcomes: Outcomes }) {
  const { t, fmt } = useI18n();
  const parts = [
    { key: 'done', n: outcomes.done, label: t('planStats.outDone'), className: 'bg-[var(--chart-series)]' },
    { key: 'ahead', n: outcomes.ahead, label: t('planStats.outAhead'), className: 'bg-[var(--chart-series)] opacity-40' },
    { key: 'dropped', n: outcomes.dropped, label: t('planStats.outDropped'), className: 'bg-ink-3 opacity-50' },
    { key: 'open', n: outcomes.open, label: t('planStats.outOpen'), className: 'ring-1 ring-inset ring-line-strong bg-surface-2' },
  ];
  const total = parts.reduce((a, p) => a + p.n, 0);
  return (
    <ChartCard
      title={t('planStats.outTitle')}
      subtitle={t('planStats.outSub')}
      table={() => ({
        columns: [t('planStats.outcome'), t('planStats.count'), t('planStats.share')],
        rows: parts.map((p) => [p.label, String(p.n), total === 0 ? '—' : fmt.percent(p.n / total)]),
      })}
    >
      {() => (
        <div>
          <div className="flex h-4 gap-[3px] overflow-hidden rounded-md" role="img" aria-label={parts.map((p) => `${p.label} ${p.n}`).join(', ')}>
            {total === 0 ? <span className="flex-1 rounded-md bg-surface-2" /> : parts.filter((p) => p.n > 0).map((p) => <span key={p.key} className={`rounded-[3px] ${p.className}`} style={{ flexGrow: p.n }} />)}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-2">
                <span className={`size-2.5 shrink-0 rounded-[2px] ${p.className}`} />
                <span className="whitespace-nowrap text-ink-2">{p.label}</span>
                <span className="ml-auto font-medium tabular-nums text-ink">{p.n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartCard>
  );
}
