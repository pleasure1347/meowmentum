import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import { ChartLine, Table2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { DataTable, type DataTableProps } from './DataTable';
import { useElementWidth } from './useElementWidth';

interface ChartCardProps {
  /** The card's name: its heading text, the chart's label and the table's caption. */
  title: string;
  /** Shown in the heading instead of the plain title, e.g. as a link. Its text should still read as `title`. */
  heading?: ReactNode;
  subtitle?: string;
  /** Figures between the heading and the chart, shown with the chart and the table alike. */
  meta?: ReactNode;
  /** Table-view twin of the chart; built only when shown. */
  table: () => Omit<DataTableProps, 'caption'>;
  className?: string;
  style?: CSSProperties;
  children: (width: number, label: string) => ReactNode;
}

/** A chart's card: title, a one-line reading guide, and the chart ⇄ table switch. */
export function ChartCard({ title, heading, subtitle, meta, table, className = '', style, children }: ChartCardProps) {
  const { t } = useI18n();
  const titleId = useId();
  const [showTable, setShowTable] = useState(false);
  const { ref, width } = useElementWidth<HTMLDivElement>();
  return (
    <figure aria-labelledby={titleId} className={`m-0 min-w-0 rounded-2xl border border-line bg-surface p-4 ${className}`} style={style}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="min-w-0 text-[15px] font-semibold text-ink">
          {heading ?? title}
        </h2>
        <button
          type="button"
          aria-pressed={showTable}
          onClick={() => setShowTable((v) => !v)}
          className="-mr-1 -mt-1 flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12px] text-ink-3 transition hover:bg-surface-2 hover:text-ink"
        >
          {showTable ? <ChartLine size={14} /> : <Table2 size={14} />}
          {showTable ? t('chart.showChart') : t('chart.showTable')}
        </button>
      </div>
      {subtitle ? <p className="mt-0.5 text-[12px] text-ink-3">{subtitle}</p> : null}
      {meta}
      <div ref={ref} className="mt-3">
        {showTable ? <DataTable caption={title} {...table()} /> : children(width, title)}
      </div>
    </figure>
  );
}
