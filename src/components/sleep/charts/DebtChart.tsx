import { debtSeries, toPoint, type SleepGoal, type SleepRecord } from '../../../domain/sleep';
import { useI18n } from '../../../i18n';
import type { DateStr } from '../../../lib/dates';
import { Chart, crisp, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { linear } from '../../charts/scale';
import { formatHours } from '../format';
import { HOUR_STEPS, hoursText, linePath, nightAxis, nightTicks, niceDomain, signedHours } from './axes';
import { Dot, useNightLabel } from './marks';

interface Props {
  records: readonly SleepRecord[];
  goal: SleepGoal;
  first: DateStr;
  last: DateStr;
}

/**
 * SPEC §5 chart 5: running total of sleep short of the goal. Above zero is
 * owed. Only logged nights count, so the line joins logged nights.
 */
export function DebtChart({ records, goal, first, last }: Props) {
  const { t, fmt } = useI18n();
  const nightLabel = useNightLabel();
  const series = debtSeries(records, goal.minutes);
  const slept = records.map((r) => toPoint(r).minutes);
  const debtText = (debt: number) =>
    debt >= 0 ? t('sleepChart.owed', { value: hoursText(debt) }) : t('sleepChart.ahead', { value: hoursText(-debt) });

  return (
    <ChartCard
      title={t('sleepChart.debtTitle')}
      subtitle={t('sleepChart.debtSub', { hours: formatHours(goal.minutes) })}
      table={() => ({
        columns: [t('sleepChart.night'), t('sleepChart.hours'), t('sleepChart.runningDebt')],
        rows: series.map((s, i) => [nightLabel(s.night), hoursText(slept[i]!), signedHours(s.debt)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 140);
        const axis = nightAxis(first, last, plot);
        const debts = series.map((s) => s.debt);
        const domain = niceDomain(Math.min(0, ...debts), Math.max(0, ...debts), HOUR_STEPS);
        const y = linear(domain.min, domain.max, plot.bottom, plot.top);
        const xy = series.map((s) => ({ x: axis.x(s.night), y: y(s.debt) }));
        const zero = y(0);
        const start = xy[0];
        const end = xy[xy.length - 1];
        const area =
          start && end ? `${linePath(xy)}L${end.x.toFixed(1)},${zero.toFixed(1)}L${start.x.toFixed(1)},${zero.toFixed(1)}Z` : '';
        const endDebt = series[series.length - 1]?.debt ?? 0;
        const labelAbove = end ? end.y - plot.top > 22 : true;

        return (
          <Chart
            plot={plot}
            label={label}
            count={series.length}
            xOf={(i) => xy[i]!.x}
            anchorOf={(i) => xy[i]!}
            tip={(i) => ({
              title: nightLabel(series[i]!.night),
              rows: [
                {
                  key: 'series',
                  value: hoursText(Math.abs(series[i]!.debt)),
                  label: t(series[i]!.debt >= 0 ? 'sleepChart.owedSoFar' : 'sleepChart.aheadSoFar'),
                },
                { value: hoursText(slept[i]!), label: t('sleepChart.thatNight') },
              ],
            })}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: signedHours(v) }))}
            xTicks={nightTicks(first, axis.days, axis.x, plot, fmt.numericDate)}
            crosshair
            under={
              <line x1={plot.left} x2={plot.right} y1={crisp(zero)} y2={crisp(zero)} stroke="var(--line-strong)" strokeWidth={1} />
            }
          >
            {(active) => (
              <>
                <path d={area} fill="var(--chart-series)" opacity={0.1} />
                {xy.length > 1 ? (
                  <path
                    d={linePath(xy)}
                    fill="none"
                    stroke="var(--chart-series)"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ) : null}
                {end ? (
                  <>
                    <Dot x={end.x} y={end.y} />
                    <text x={end.x - 8} y={labelAbove ? end.y - 10 : end.y + 18} textAnchor="end" className="chart-label">
                      {debtText(endDebt)}
                    </text>
                  </>
                ) : null}
                {active !== null ? <Dot x={xy[active]!.x} y={xy[active]!.y} r={5} /> : null}
              </>
            )}
          </Chart>
        );
      }}
    </ChartCard>
  );
}
