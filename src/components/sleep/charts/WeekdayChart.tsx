import { weekdayAverages, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import { addDays, weekdayIndex } from '../../../lib/dates';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { barPath, barWidthFor, linear } from '../../charts/scale';
import { HOUR_STEPS, hoursText, niceDomain } from './axes';
import { GoalLabel, GoalLine } from './marks';

/** Any Monday: weekday names come from the locale's own formatter. */
const A_MONDAY = '2024-01-01';

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  className?: string;
}

/** SPEC §5 chart 4: average sleep by the weekday the night starts on, Monday first. */
export function WeekdayChart({ records, goal, className }: Props) {
  const { t, fmt } = useI18n();
  const averages = weekdayAverages(records);
  const counts = Array.from({ length: 7 }, () => 0);
  for (const r of records) counts[weekdayIndex(r.night)]! += 1;
  const names = averages.map((_, i) => fmt.weekdayShort(addDays(A_MONDAY, i)));
  const goalText = hoursText(goal.minutes);

  return (
    <ChartCard
      className={className}
      title={t('sleepChart.weekdayTitle')}
      subtitle={t('sleepChart.weekdaySub')}
      table={() => ({
        columns: [t('sleepChart.weekday'), t('sleepChart.average'), t('sleepChart.nights')],
        rows: names.map((name, i) => [name, averages[i] == null ? '—' : hoursText(averages[i]!), String(counts[i])]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 130);
        const slot = plot.width / 7;
        const barWidth = barWidthFor(slot);
        const known = averages.filter((v): v is number => v !== null);
        // Headroom above the goal so its line never sits on the plot's top edge.
        const domain = niceDomain(0, Math.max(...known, goal.minutes) + 20, HOUR_STEPS);
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const x = (i: number) => plot.left + (i + 0.5) * slot;

        return (
          <Chart
            plot={plot}
            label={label}
            count={7}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(averages[i] ?? 0) })}
            tip={(i) => {
              const avg = averages[i];
              return {
                title: t('sleepChart.weekdayNights', { day: names[i]! }),
                rows:
                  avg == null
                    ? [{ value: '—', label: t('sleepChart.noNights') }]
                    : [
                        { key: 'series', value: hoursText(avg), label: t('sleepChart.averageOf', { n: counts[i]! }) },
                        { key: 'goal', value: goalText, label: t('sleepChart.goal') },
                      ],
              };
            }}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: hoursText(v) }))}
            xTicks={names.map((name, i) => ({ pos: x(i), label: name }))}
            bandOf={(i) => ({ x: x(i) - Math.min(slot, 36) / 2, width: Math.min(slot, 36) })}
            under={<GoalLine plot={plot} y={y(goal.minutes)} />}
            over={<GoalLabel plot={plot} y={y(goal.minutes)} label={t('sleepChart.goalValue', { value: goalText })} />}
          >
            {() =>
              averages.map((avg, i) =>
                avg == null ? null : (
                  <path key={i} d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(avg))} fill="var(--chart-series)" />
                ),
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
