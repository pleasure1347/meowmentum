import { toPoint, type SleepQuality, type SleepRecord } from '../../../domain/sleep';
import { useI18n, type MessageKey } from '../../../i18n';
import { diffDays } from '../../../lib/dates';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { linear } from '../../charts/scale';
import { HOUR_STEPS, hoursText, niceDomain } from './axes';
import { Dot, useNightLabel } from './marks';

const QUALITY_ROWS: readonly SleepQuality[] = [1, 2, 3, 4, 5];
/** The pointer has to be this close (px) to a dot to pick it. */
const PICK_RADIUS = 24;

/** A small, stable vertical offset per night so nights with the same score don't hide each other. */
const jitter = (night: string) => ((((diffDays(night, '2000-01-01') * 7) % 9) + 9) % 9) - 4;

interface Props {
  records: readonly SleepRecord[];
  className?: string;
}

/** SPEC §5 chart 7: each night's quality score against how long it lasted. */
export function ScatterChart({ records, className }: Props) {
  const { t } = useI18n();
  const nightLabel = useNightLabel();
  const points = records.map(toPoint);
  const qualityText = (q: SleepQuality) => `${t('sleepChart.qualityValue', { n: q })} · ${t(`sleep.quality${q}` as MessageKey)}`;

  return (
    <ChartCard
      className={className}
      title={t('sleepChart.scatterTitle')}
      subtitle={t('sleepChart.scatterSub')}
      table={() => ({
        columns: [t('sleepChart.night'), t('sleepChart.hours'), t('sleepChart.quality')],
        rows: points.map((p) => [nightLabel(p.night), hoursText(p.minutes), String(p.quality)]),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 150);
        const minutes = points.map((p) => p.minutes);
        const domain = niceDomain(Math.min(...minutes), Math.max(...minutes), HOUR_STEPS, Math.max(2, Math.floor(plot.width / 56)));
        const x = linear(domain.min, domain.max, plot.left, plot.right);
        const y = linear(0.5, 5.5, plot.bottom, plot.top);
        const xy = points.map((p) => ({ x: x(p.minutes), y: y(p.quality) + jitter(p.night) }));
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

        return (
          <Chart
            plot={plot}
            label={label}
            count={points.length}
            xOf={(i) => xy[i]!.x}
            pick={pick}
            anchorOf={(i) => xy[i]!}
            tip={(i) => ({
              title: nightLabel(points[i]!.night),
              rows: [
                { key: 'series', value: hoursText(points[i]!.minutes), label: t('sleepChart.hours') },
                { value: qualityText(points[i]!.quality) },
              ],
            })}
            yTicks={QUALITY_ROWS.map((q) => ({ pos: y(q), label: String(q) }))}
            xTicks={domain.values.map((v) => ({ pos: x(v), label: hoursText(v) }))}
          >
            {(active) => (
              <>
                {xy.map((p, i) => (
                  <Dot key={points[i]!.night} x={p.x} y={p.y} />
                ))}
                {active !== null ? <Dot x={xy[active]!.x} y={xy[active]!.y} r={6} /> : null}
              </>
            )}
          </Chart>
        );
      }}
    </ChartCard>
  );
}
