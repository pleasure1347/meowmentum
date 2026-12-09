import { durationHistogram, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import { Chart, makePlot, type Tick } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { barPath, barWidthFor, linear } from '../../charts/scale';
import { formatHours } from '../format';
import { COUNT_STEPS, hoursText, niceDomain } from './axes';
import { GoalLabelV, GoalLineV } from './marks';

const BIN = 30;

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  className?: string;
}

/** SPEC §5 chart 6: how many nights fall in each half-hour band of sleep. */
export function HistogramChart({ records, goal, className }: Props) {
  const { t } = useI18n();
  const found = durationHistogram(records, BIN);
  const counts = new Map(found.map((b) => [b.from, b.count]));
  // Widen the bands to reach the goal so its line always has a place.
  const goalBin = Math.floor(goal.minutes / BIN) * BIN;
  const start = Math.min(found[0]?.from ?? goalBin, goalBin);
  const end = Math.max((found[found.length - 1]?.from ?? goalBin) + BIN, goalBin + BIN);
  const bins = Array.from({ length: (end - start) / BIN }, (_, i) => {
    const from = start + i * BIN;
    return { from, count: counts.get(from) ?? 0 };
  });
  const bandText = (from: number) => `${formatHours(from)}–${formatHours(from + BIN)}h`;
  const nightsText = (n: number) => t('sleepChart.nightsCount', { n });

  return (
    <ChartCard
      className={className}
      title={t('sleepChart.histogramTitle')}
      subtitle={t('sleepChart.histogramSub')}
      table={() => ({
        columns: [t('sleepChart.band'), t('sleepChart.nights')],
        rows: bins.map((b) => [bandText(b.from), String(b.count)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 130);
        const slot = plot.width / bins.length;
        const barWidth = barWidthFor(slot);
        const edge = (minutes: number) => plot.left + ((minutes - start) / BIN) * slot;
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const domain = niceDomain(0, Math.max(...bins.map((b) => b.count)), COUNT_STEPS);
        const y = linear(0, domain.max, plot.bottom, plot.top);
        // Whole-hour boundaries, thinned so labels keep ~36px apart.
        const hours: number[] = [];
        for (let m = Math.ceil(start / 60) * 60; m <= end; m += 60) hours.push(m);
        const every = Math.max(1, Math.ceil(36 / (slot * 2)));
        const xTicks: Tick[] = hours.filter((_, i) => i % every === 0).map((m) => ({ pos: edge(m), label: hoursText(m) }));

        return (
          <Chart
            plot={plot}
            label={label}
            count={bins.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(bins[i]!.count) })}
            tip={(i) => ({ title: bandText(bins[i]!.from), rows: [{ key: 'series', value: nightsText(bins[i]!.count) }] })}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: String(v) }))}
            xTicks={xTicks}
            bandOf={(i) => ({ x: x(i) - slot / 2, width: slot })}
            under={<GoalLineV plot={plot} x={edge(goal.minutes)} />}
            over={<GoalLabelV plot={plot} x={edge(goal.minutes)} label={t('sleepChart.goalValue', { value: hoursText(goal.minutes) })} />}
          >
            {() =>
              bins.map((b, i) =>
                b.count === 0 ? null : (
                  <path key={b.from} d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(b.count))} fill="var(--chart-series)" />
                ),
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
