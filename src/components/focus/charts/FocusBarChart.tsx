import { useI18n } from '../../../i18n';
import { Chart, makePlot, type Plot, type Tick } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import type { DataTableProps } from '../../charts/DataTable';
import { barPath, barWidthFor, linear } from '../../charts/scale';
import { minuteDomain, minuteTick } from './minutes';
import { minutesText } from '../format';

export interface FocusBar {
  key: string;
  minutes: number;
}

interface FocusBarChartProps {
  title: string;
  subtitle?: string;
  className?: string;
  bars: readonly FocusBar[];
  table: () => Omit<DataTableProps, 'caption'>;
  /** x-axis labels; `slot` is each bar's width of the plot. */
  xTicks: (plot: Plot, slot: number) => Tick[];
  /** Tooltip title and the secondary label beside the minutes. */
  tipTitle: (i: number) => string;
  tipLabel: (i: number) => string;
  height?: number;
}

/**
 * One series of focus minutes as columns from a zero baseline: per day, per
 * week, or per hour of the day. Days with no focus leave their slot empty.
 */
export function FocusBarChart({ title, subtitle, className, bars, table, xTicks, tipTitle, tipLabel, height = 140 }: FocusBarChartProps) {
  const { t } = useI18n();

  return (
    <ChartCard title={title} subtitle={subtitle} className={className} table={table}>
      {(width, label) => {
        const plot = makePlot(width, height);
        const slot = plot.width / Math.max(1, bars.length);
        const barWidth = barWidthFor(slot);
        const domain = minuteDomain(Math.max(0, ...bars.map((b) => b.minutes)));
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const band = Math.min(slot, 36);

        return (
          <Chart
            plot={plot}
            label={label}
            count={bars.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(bars[i]!.minutes) })}
            tip={(i) => ({ title: tipTitle(i), rows: [{ key: 'series', value: minutesText(t, bars[i]!.minutes), label: tipLabel(i) }] })}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: minuteTick(v, domain.step, (n) => t('focusChart.minTick', { n })) }))}
            xTicks={xTicks(plot, slot)}
            bandOf={(i) => ({ x: x(i) - band / 2, width: band })}
          >
            {() =>
              bars.map((bar, i) =>
                bar.minutes > 0 ? (
                  <path key={bar.key} d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(bar.minutes))} fill="var(--chart-series)" />
                ) : null,
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
