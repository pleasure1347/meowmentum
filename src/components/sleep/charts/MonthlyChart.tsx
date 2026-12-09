import { monthlyAverages, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { barPath, barWidthFor, linear, spreadIndexes } from '../../charts/scale';
import { HOUR_STEPS, hoursText, monthSpan, niceDomain } from './axes';
import { GoalLabel, GoalLine } from './marks';

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  className?: string;
}

/** Months with at least one logged night: the chart needs two of them. */
export const monthsLogged = (records: readonly SleepRecord[]) => new Set(records.map((r) => r.night.slice(0, 7))).size;

/** SPEC §5 chart 8: average sleep per night, month by month. Empty months keep their slot. */
export function MonthlyChart({ records, goal, className }: Props) {
  const { t, fmt } = useI18n();
  const found = monthlyAverages(records);
  const byMonth = new Map(found.map((m) => [m.month, m]));
  const months = found.length > 0 ? monthSpan(found[0]!.month, found[found.length - 1]!.month) : [];
  const items = months.map((month) => byMonth.get(month) ?? { month, minutes: null, nights: 0 });
  const title = (month: string) => fmt.monthTitle(`${month}-01`);
  const goalText = hoursText(goal.minutes);

  return (
    <ChartCard
      className={className}
      title={t('sleepChart.monthlyTitle')}
      subtitle={t('sleepChart.monthlySub')}
      table={() => ({
        columns: [t('sleepChart.month'), t('sleepChart.average'), t('sleepChart.nights')],
        rows: items.map((m) => [title(m.month), m.minutes === null ? '—' : hoursText(m.minutes), String(m.nights)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 130);
        const slot = plot.width / items.length;
        const barWidth = barWidthFor(slot);
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const known = items.flatMap((m) => (m.minutes === null ? [] : [m.minutes]));
        const domain = niceDomain(0, Math.max(...known, goal.minutes) + 20, HOUR_STEPS);
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const labelled = spreadIndexes(items.length, Math.max(2, Math.min(12, Math.floor(plot.width / 40))));
        // January shows its year instead, so a multi-year span stays readable.
        const tickLabel = (month: string) => (month.endsWith('-01') ? month.slice(0, 4) : fmt.monthShort(`${month}-01`));

        return (
          <Chart
            plot={plot}
            label={label}
            count={items.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(items[i]!.minutes ?? 0) })}
            tip={(i) => {
              const m = items[i]!;
              return {
                title: title(m.month),
                rows:
                  m.minutes === null
                    ? [{ value: '—', label: t('sleepChart.noNights') }]
                    : [
                        { key: 'series', value: hoursText(m.minutes), label: t('sleepChart.averageOf', { n: m.nights }) },
                        { key: 'goal', value: goalText, label: t('sleepChart.goal') },
                      ],
              };
            }}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: hoursText(v) }))}
            xTicks={labelled.map((i) => ({ pos: x(i), label: tickLabel(items[i]!.month) }))}
            bandOf={(i) => ({ x: x(i) - Math.min(slot, 36) / 2, width: Math.min(slot, 36) })}
            under={<GoalLine plot={plot} y={y(goal.minutes)} />}
            over={<GoalLabel plot={plot} y={y(goal.minutes)} label={t('sleepChart.goalValue', { value: goalText })} />}
          >
            {() =>
              items.map((m, i) =>
                m.minutes === null ? null : (
                  <path key={m.month} d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(m.minutes))} fill="var(--chart-series)" />
                ),
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
