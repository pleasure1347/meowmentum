import { eveningOffset, offsetToTime, toPoint, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import type { DateStr } from '../../../lib/dates';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { barWidthFor, linear, rangePath } from '../../charts/scale';
import { HOUR_STEPS, hoursText, nightAxis, nightTicks, niceDomain } from './axes';
import { GoalLabel, GoalLine, useNightLabel } from './marks';

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  first: DateStr;
  last: DateStr;
}

/**
 * SPEC §5 chart 2: one floating bar per night from falling asleep to waking,
 * so drift in the schedule shows. Time runs downward like a day planner.
 */
export function TimelineChart({ records, goal, first, last }: Props) {
  const { t, fmt } = useI18n();
  const nightLabel = useNightLabel();
  const points = records.map(toPoint);
  const goalOffset = eveningOffset(goal.bedtime);

  return (
    <ChartCard
      title={t('sleepChart.timelineTitle')}
      subtitle={t('sleepChart.timelineSub', { goal: goal.bedtime })}
      table={() => ({
        columns: [t('sleepChart.night'), t('sleepChart.bedtime'), t('sleepChart.wake')],
        rows: records.map((r) => [nightLabel(r.night), r.bedtime, r.wake]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 180);
        const axis = nightAxis(first, last, plot);
        const lo = Math.min(...points.map((p) => p.bedOffset), goalOffset);
        const hi = Math.max(...points.map((p) => p.wakeOffset), goalOffset);
        const domain = niceDomain(lo, hi, HOUR_STEPS, 5);
        const y = linear(domain.min, domain.max, plot.top, plot.bottom);
        const barWidth = barWidthFor(axis.slot);
        const xs = points.map((p) => axis.x(p.night));

        return (
          <Chart
            plot={plot}
            label={label}
            count={points.length}
            xOf={(i) => xs[i]!}
            anchorOf={(i) => ({ x: xs[i]!, y: (y(points[i]!.bedOffset) + y(points[i]!.wakeOffset)) / 2 })}
            tip={(i) => ({
              title: nightLabel(points[i]!.night),
              rows: [
                { key: 'series', value: `${records[i]!.bedtime} – ${records[i]!.wake}`, label: hoursText(points[i]!.minutes) },
                { key: 'goal', value: goal.bedtime, label: t('sleepChart.goalBedtime') },
              ],
            })}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: offsetToTime(v) }))}
            xTicks={nightTicks(first, axis.days, axis.x, plot, fmt.numericDate)}
            bandOf={(i) => {
              const w = Math.max(barWidth + 6, Math.min(axis.slot, 32));
              return { x: xs[i]! - w / 2, width: w };
            }}
            under={<GoalLine plot={plot} y={y(goalOffset)} />}
            over={<GoalLabel plot={plot} y={y(goalOffset)} label={t('sleepChart.goalValue', { value: goal.bedtime })} />}
          >
            {() =>
              points.map((p, i) => (
                <path
                  key={p.night}
                  d={rangePath(xs[i]! - barWidth / 2, barWidth, y(p.bedOffset), y(p.wakeOffset))}
                  fill="var(--chart-series)"
                />
              ))
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
