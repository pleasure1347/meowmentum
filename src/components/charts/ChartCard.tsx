import { useId, useState, type ReactNode } from 'react';
import { ChartLine, Table2 } from 'lucide-react';
import { useI18n } from '../../i18n';
import { DataTable, type DataTableProps } from './DataTable';
import { useElementWidth } from './useElementWidth';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  /** Table-view twin of the chart; built only when shown. */
  table: () => Omit<DataTableProps, 'caption'>;
  className?: string;
  children: (width: number, label: string) => ReactNode;
}

/** A chart's card: title, a one-line reading guide, and the chart ⇄ table switch. */
export function ChartCard({ title, subtitle, table, className = '', children }: ChartCardProps) {
  const { t } = useI18n();
  const titleId = useId();
  const [showTable, setShowTable] = useState(false);
  const { ref, width } = useElementWidth<HTMLDivElement>();
  return (
    <figure aria-labelledby={titleId} className={`m-0 min-w-0 rounded-2xl border border-line bg-surface p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="min-w-0 text-[15px] font-semibold text-ink">
          {title}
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
      <div ref={ref} className="mt-3">
        {showTable ? <DataTable caption={title} {...table()} /> : children(width, title)}
      </div>
    </figure>
  );
}
