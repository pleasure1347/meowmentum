import type { Measured, EstimateStats, SpentDay, TaskTime } from '../../../domain/planStats';
import { ESTIMATE_BUCKETS, ESTIMATE_MIN } from '../../../domain/planStats';
import { useI18n, type MessageKey } from '../../../i18n';
import { MASK, usePrivateMode } from '../../../lib/privacy';
import { Chart, makePlot, type Plot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { barWidthFor, linear, spreadIndexes } from '../../charts/scale';
import { minuteDomain, minuteTick } from '../../focus/charts/minutes';
import { minutesText } from '../../focus/format';
import { formatHours } from '../../sleep/format';

const PICK_RADIUS = 24;

function spreadTicks(count: number, plot: Plot, slot: number, label: (i: number) => string) {
  const n = Math.max(2, Math.min(7, Math.floor(plot.width / 72)));
  return spreadIndexes(count, n).map((i) => ({ pos: plot.left + (i + 0.5) * slot, label: label(i) }));
}

const BUCKET_KEY: Record<(typeof ESTIMATE_BUCKETS)[number], MessageKey> = {
  'much-shorter': 'planStats.bucketMuchShorter',
  about: 'planStats.bucketAbout',
  longer: 'planStats.bucketLonger',
  'much-longer': 'planStats.bucketMuchLonger',
};

/**
 * 时间准不准: each measured task as a dot, planned length across, real time
 * up; dots above the dashed line took longer than planned. Tasks never
 * started from "start focus" have no real time and are only counted.
 */
export function EstimateCard({ stats }: { stats: EstimateStats }) {
  const { t, fmt } = useI18n();
  const privateMode = usePrivateMode();
  const title = (m: Measured) => (privateMode ? MASK : m.title);
  // Sorted by planned length: the chart steps through dots left to right.
  const points = [...stats.measured].sort((a, b) => a.planned - b.planned || a.actual - b.actual);
  const verdict =
    stats.verdict === null
      ? t('planStats.estimateFew', { min: ESTIMATE_MIN })
      : t(stats.verdict === 'short' ? 'planStats.estimateShort' : stats.verdict === 'long' ? 'planStats.estimateLong' : 'planStats.estimateGood', {
          ratio: (stats.medianRatio ?? 1).toFixed(1),
        });

  return (
    <ChartCard
      title={t('planStats.estimateTitle')}
      subtitle={t('planStats.estimateSub')}
      meta={
        <div className="space-y-1">
          <p className="text-[14px] font-medium text-ink" data-testid="estimate-verdict">
            {verdict}
          </p>
          <p className="text-[12px] text-ink-3">{t('planStats.estimateCounts', { measured: stats.measured.length, unmeasured: stats.unmeasured })}</p>
        </div>
      }
      table={() => ({
        columns: [t('planStats.date'), t('planStats.task'), t('planStats.planned'), t('planStats.actual'), t('planStats.ratio')],
        rows: stats.measured.map((m) => [fmt.monthDay(m.date), title(m), minutesText(t, m.planned), minutesText(t, m.actual), `${(m.actual / m.planned).toFixed(1)}×`]),
      })}
    >
      {(width, label) => {
        if (points.length === 0) return <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-ink-2">{t('planStats.estimateEmpty')}</p>;
        const plot = makePlot(width, 170);
        const domain = minuteDomain(Math.max(...points.map((p) => Math.max(p.planned, p.actual))));
        const x = linear(0, domain.max, plot.left, plot.right);
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const xy = points.map((p) => ({ x: x(p.planned), y: y(p.actual) }));
        const pick = (px: number, py: number) => {
          let best: number | null = null;
          let bestDistance = PICK_RADIUS;
          xy.forEach((p, i) => {
            const d = Math.hypot(p.x - px, p.y - py);
            if (d <= bestDistance) {
              best = i;
              bestDistance = d;
            }
          });
          return best;
        };
        const tick = (v: number) => minuteTick(v, domain.step, (n) => t('focusChart.minTick', { n }));
        return (
          <>
            <Chart
              plot={plot}
              label={label}
              count={points.length}
              xOf={(i) => xy[i]!.x}
              pick={pick}
              anchorOf={(i) => xy[i]!}
              tip={(i) => {
                const p = points[i]!;
                return {
                  title: `${fmt.monthDay(p.date)} · ${title(p)}`,
                  rows: [
                    { label: t('planStats.planned'), value: minutesText(t, p.planned) },
                    { key: 'series', label: t('planStats.actual'), value: minutesText(t, p.actual) },
                  ],
                };
              }}
              yTicks={domain.values.map((v) => ({ pos: y(v), label: tick(v) }))}
              xTicks={domain.values.map((v) => ({ pos: x(v), label: tick(v) }))}
              under={<line x1={x(0)} y1={y(0)} x2={x(domain.max)} y2={y(domain.max)} stroke="var(--chart-goal)" strokeDasharray="4 4" strokeWidth={1.5} />}
              seriesColor="var(--chart-series)"
            >
              {(active) =>
                xy.map((p, i) => {
                  const over = points[i]!.actual > points[i]!.planned;
                  return (
                    <circle
                      key={points[i]!.id}
                      cx={p.x}
                      cy={p.y}
                      r={i === active ? 6 : 4}
                      fill="var(--chart-series)"
                      fillOpacity={over ? 1 : 0.4}
                      stroke="var(--surface)"
                      strokeWidth={1.5}
                    />
                  );
                })
              }
            </Chart>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-4">
              {ESTIMATE_BUCKETS.map((b) => (
                <li key={b} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-2.5 py-1.5">
                  <span className="text-ink-2">{t(BUCKET_KEY[b])}</span>
                  <span className="font-medium tabular-nums text-ink">{stats.buckets[b]}</span>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </ChartCard>
  );
}

const KINDS = [
  { key: 'tasks', label: 'planStats.kindTasks', fill: 'var(--chart-series)', opacity: 1 },
  { key: 'classes', label: 'planStats.kindClasses', fill: 'var(--chart-goal)', opacity: 0.75 },
  { key: 'blocks', label: 'planStats.kindBlocks', fill: 'var(--chart-series)', opacity: 0.3 },
] as const satisfies readonly { key: keyof Omit<SpentDay, 'date'>; label: MessageKey; fill: string; opacity: number }[];

/** 时间去了哪里: each day's time stacked by kind (done tasks, classes, taken time), with the range's totals. */
export function TimeSpentCard({ days }: { days: readonly SpentDay[] }) {
  const { t, fmt } = useI18n();
  const totals = KINDS.map((k) => days.reduce((sum, d) => sum + d[k.key], 0));
  const all = totals.reduce((a, b) => a + b, 0);
  const dayTotal = (d: SpentDay) => d.tasks + d.classes + d.blocks;
  return (
    <ChartCard
      title={t('planStats.spentTitle')}
      subtitle={t('planStats.spentSub')}
      meta={
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
          {KINDS.map((k, i) => (
            <li key={k.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: k.fill, opacity: k.opacity }} />
              <span className="text-ink-2">{t(k.label)}</span>
              <span className="font-medium tabular-nums text-ink">
                {formatHours(totals[i]!)} {t('planStats.hoursUnit')}
              </span>
              <span className="text-ink-3">{all === 0 ? '' : fmt.percent(totals[i]! / all)}</span>
            </li>
          ))}
        </ul>
      }
      table={() => ({
        columns: [t('planStats.date'), ...KINDS.map((k) => t(k.label))],
        rows: days.filter((d) => dayTotal(d) > 0).map((d) => [fmt.monthDay(d.date), ...KINDS.map((k) => minutesText(t, d[k.key]))]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 150);
        const slot = plot.width / Math.max(1, days.length);
        const barWidth = barWidthFor(slot);
        const domain = minuteDomain(Math.max(0, ...days.map(dayTotal)));
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const band = Math.min(slot, 36);
        return (
          <Chart
            plot={plot}
            label={label}
            count={days.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(dayTotal(days[i]!)) })}
            tip={(i) => {
              const d = days[i]!;
              return {
                title: fmt.weekdayLong(d.date),
                rows: dayTotal(d) === 0 ? [{ value: t('planStats.nothingPlanned') }] : KINDS.filter((k) => d[k.key] > 0).map((k) => ({ label: t(k.label), value: minutesText(t, d[k.key]) })),
              };
            }}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: minuteTick(v, domain.step, (n) => t('focusChart.minTick', { n })) }))}
            xTicks={spreadTicks(days.length, plot, slot, (i) => fmt.numericDate(days[i]!.date))}
            bandOf={(i) => ({ x: x(i) - band / 2, width: band })}
            seriesColor="var(--chart-series)"
          >
            {() =>
              days.map((d, i) => {
                let base = 0;
                return (
                  <g key={d.date}>
                    {KINDS.map((k) => {
                      const v = d[k.key];
                      if (v <= 0) return null;
                      const from = base;
                      base += v;
                      return <rect key={k.key} x={x(i) - barWidth / 2} width={barWidth} y={y(base)} height={Math.max(0, y(from) - y(base) - (from > 0 ? 1 : 0))} fill={k.fill} opacity={k.opacity} rx={Math.min(2, barWidth / 4)} />;
                    })}
                  </g>
                );
              })
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}

/** Which tasks took the most time in the range (real time where recorded). */
export function TopTasksCard({ rows }: { rows: TaskTime[] }) {
  const { t } = useI18n();
  const privateMode = usePrivateMode();
  const max = Math.max(1, ...rows.map((r) => r.minutes));
  return (
    <ChartCard
      title={t('planStats.topTitle')}
      subtitle={t('planStats.topSub')}
      table={() => ({
        columns: [t('planStats.task'), t('planStats.minutes'), t('planStats.count')],
        rows: rows.map((r) => [privateMode ? MASK : r.title, minutesText(t, r.minutes), String(r.count)]),
      })}
    >
      {() =>
        rows.length === 0 ? (
          <p className="text-[13px] text-ink-2">{t('planStats.topEmpty')}</p>
        ) : (
          <ul className="space-y-2.5">
            {rows.map((r) => (
              <li key={r.title} className="text-[13px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-ink">{privateMode ? MASK : r.title}</span>
                  <span className="shrink-0 tabular-nums text-ink-2">
                    {minutesText(t, r.minutes)} · {t('planStats.timesN', { n: r.count })}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-[var(--chart-series)]" style={{ width: `${(r.minutes / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )
      }
    </ChartCard>
  );
}
