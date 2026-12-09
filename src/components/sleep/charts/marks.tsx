import { useI18n } from '../../../i18n';
import type { DateStr } from '../../../lib/dates';
import { crisp, type Plot } from '../../charts/Chart';

/** Dashed goal line across the plot (a threshold, so dashed). Drawn under the marks. */
export function GoalLine({ plot, y }: { plot: Plot; y: number }) {
  const yy = crisp(y);
  return <line x1={plot.left} x2={plot.right} y1={yy} y2={yy} stroke="var(--chart-goal)" strokeWidth={1.5} strokeDasharray="4 4" />;
}

/** The goal line's direct label, at its right end. Drawn over the marks, with a surface halo. */
export function GoalLabel({ plot, y, label }: { plot: Plot; y: number; label: string }) {
  // Above the line unless the text would leave the chart; below it, it would sit on the bars.
  const below = y < 18;
  return (
    <text x={plot.right} y={below ? crisp(y) + 14 : crisp(y) - 6} textAnchor="end" className="chart-label">
      {label}
    </text>
  );
}

/** Vertical dashed goal line (on a duration x-axis). */
export function GoalLineV({ plot, x }: { plot: Plot; x: number }) {
  const xx = crisp(x);
  return <line x1={xx} x2={xx} y1={plot.top} y2={plot.bottom} stroke="var(--chart-goal)" strokeWidth={1.5} strokeDasharray="4 4" />;
}

export function GoalLabelV({ plot, x, label }: { plot: Plot; x: number; label: string }) {
  const nearRight = plot.right - x < 48;
  const xx = crisp(x);
  return (
    <text x={nearRight ? xx - 5 : xx + 5} y={plot.top + 10} textAnchor={nearRight ? 'end' : 'start'} className="chart-label">
      {label}
    </text>
  );
}

/** Marker: ≥8px, filled with the series color, with a 2px surface ring so it reads over lines. */
export function Dot({ x, y, r = 4 }: { x: number; y: number; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill="var(--chart-series)" stroke="var(--surface)" strokeWidth={2} />;
}

/** "12/9 周三" — short enough for tooltips and table rows. */
export function useNightLabel(): (night: DateStr) => string {
  const { fmt } = useI18n();
  return (night) => `${fmt.numericDate(night)} ${fmt.weekdayShort(night)}`;
}
