import { Chart, makePlot, type Plot, type Tick, type Tip } from './Chart';
import { ChartCard } from './ChartCard';
import type { DataTableProps } from './DataTable';
import { barPath, barWidthFor, linear } from './scale';

export interface Bar {
  key: string;
  /** null: nothing to show for this slot (no data); the slot stays empty. */
  value: number | null;
}

export interface BarDomain {
  max: number;
  step: number;
  values: readonly number[];
}

interface BarChartProps {
  title: string;
  subtitle?: string;
  className?: string;
  bars: readonly Bar[];
  table: () => Omit<DataTableProps, 'caption'>;
  /** The y-axis from 0 that fits the largest bar. */
  domain: (max: number) => BarDomain;
  yTick: (value: number, step: number) => string;
  /** x-axis labels; `slot` is each bar's width of the plot. */
  xTicks: (plot: Plot, slot: number) => Tick[];
  tip: (i: number) => Tip;
  /** Fill of the bars; the app's chart violet unless the series is one habit. */
  color?: string;
  height?: number;
}

/**
 * One series as columns from a zero baseline. A slot with no value, or a
 * value of 0, stays empty; its tooltip and the table view still say which.
 */
export function BarChart({
  title,
  subtitle,
  className,
  bars,
  table,
  domain: makeDomain,
  yTick,
  xTicks,
  tip,
  color = 'var(--chart-series)',
  height = 140,
}: BarChartProps) {
  return (
    <ChartCard title={title} subtitle={subtitle} className={className} table={table}>
      {(width, label) => {
        const plot = makePlot(width, height);
        const slot = plot.width / Math.max(1, bars.length);
        const barWidth = barWidthFor(slot);
        const domain = makeDomain(Math.max(0, ...bars.map((b) => b.value ?? 0)));
        const y = linear(0, domain.max, plot.bottom, plot.top);
        const x = (i: number) => plot.left + (i + 0.5) * slot;
        const band = Math.min(slot, 36);

        return (
          <Chart
            plot={plot}
            label={label}
            count={bars.length}
            xOf={x}
            anchorOf={(i) => ({ x: x(i), y: y(bars[i]!.value ?? 0) })}
            tip={tip}
            yTicks={domain.values.map((v) => ({ pos: y(v), label: yTick(v, domain.step) }))}
            xTicks={xTicks(plot, slot)}
            bandOf={(i) => ({ x: x(i) - band / 2, width: band })}
            seriesColor={color}
          >
            {() =>
              bars.map((bar, i) =>
                bar.value !== null && bar.value > 0 ? (
                  <path key={bar.key} d={barPath(x(i) - barWidth / 2, barWidth, y(0), y(bar.value))} fill={color} />
                ) : null,
              )
            }
          </Chart>
        );
      }}
    </ChartCard>
  );
}
