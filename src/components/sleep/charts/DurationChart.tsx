import { toPoint, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import type { DateStr } from '../../../lib/dates';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { linear } from '../../charts/scale';
import { formatHours } from '../format';
import { consecutiveRuns, HOUR_STEPS, hoursText, linePath, nightAxis, nightTicks, niceDomain } from './axes';
import { Dot, GoalLabel, GoalLine, useNightLabel } from './marks';

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  first: DateStr;
  last: DateStr;
}

/** SPEC §5 chart 1: hours slept per night against the dashed goal. */
export function DurationChart({ records, goal, first, last }: Props) {
  const { t, fmt } = useI18n();
  const nightLabel = useNightLabel();
  const points = records.map(toPoint);
  const goalText = hoursText(goal.minutes);

  return (
    <ChartCard
      title={t('sleepChart.durationTitle')}
      subtitle={t('sleepChart.durationSub', { hours: formatHours(goal.minutes) })}
      table={() => ({
        columns: [t('sleepChart.night'), t('sleepChart.hours')],
        rows: points.map((p) => [nightLabel(p.night), hoursText(p.minutes)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 160);
        const axis = nightAxis(first, last, plot);
        const values = points.map((p) => p.minutes);
        const lo = Math.min(...values, goal.minutes);
        const hi = Math.max(...values, goal.minutes);
        const pad = Math.max(15, (hi - lo) * 0.08);
        const domain = niceDomain(lo - pad, hi + pad, HOUR_STEPS);
        const y = linear(domain.min, domain.max, plot.bottom, plot.top);
        const xy = points.map((p) => ({ x: axis.x(p.night), y: y(p.minutes) }));
        const runs = consecutiveRuns(points.map((p, i) => ({ night: p.night, ...xy[i]! })));
        const end = xy[xy.length - 1];

        return (
          <Chart
            plot={plot}
            label={label}
            count={points.length}
            xOf={(i) => xy[i]!.x}
            anchorOf={(i) => xy[i]!}
            tip={(i) => ({
              title: nightLabel(points[i]!.night),
              rows: [
                { key: 'series', value: hoursText(points[i]!.minutes), label: t('sleepChart.slept') },
                { key: 'goal', value: goalText, label: t('sleepChart.goal') },
              ],
            })}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: hoursText(v) }))}
            xTicks={nightTicks(first, axis.days, axis.x, plot, fmt.numericDate)}
            crosshair
            under={<GoalLine plot={plot} y={y(goal.minutes)} />}
            over={<GoalLabel plot={plot} y={y(goal.minutes)} label={t('sleepChart.goalValue', { value: goalText })} />}
          >
            {(active) => (
              <>
                {runs.map((run) =>
                  run.length > 1 ? (
                    <path
                      key={run[0]!.night}
                      d={linePath(run)}
                      fill="none"
                      stroke="var(--chart-series)"
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  ) : (
                    <Dot key={run[0]!.night} x={run[0]!.x} y={run[0]!.y} />
                  ),
                )}
                {end ? <Dot x={end.x} y={end.y} /> : null}
                {active !== null ? <Dot x={xy[active]!.x} y={xy[active]!.y} r={5} /> : null}
              </>
            )}
          </Chart>
        );
      }}
    </ChartCard>
  );
}
