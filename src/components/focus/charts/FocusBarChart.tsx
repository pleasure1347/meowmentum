import { useI18n } from '../../../i18n';
import { BarChart } from '../../charts/BarChart';
import type { Plot, Tick } from '../../charts/Chart';
import type { DataTableProps } from '../../charts/DataTable';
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
export function FocusBarChart({ title, subtitle, className, bars, table, xTicks, tipTitle, tipLabel, height }: FocusBarChartProps) {
  const { t } = useI18n();
  return (
    <BarChart
      title={title}
      subtitle={subtitle}
      className={className}
      table={table}
      height={height}
      bars={bars.map((b) => ({ key: b.key, value: b.minutes }))}
      domain={minuteDomain}
      yTick={(v, step) => minuteTick(v, step, (n) => t('focusChart.minTick', { n }))}
      xTicks={xTicks}
      tip={(i) => ({ title: tipTitle(i), rows: [{ key: 'series', value: minutesText(t, bars[i]!.minutes), label: tipLabel(i) }] })}
    />
  );
}
