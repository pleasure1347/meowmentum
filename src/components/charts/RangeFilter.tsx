import { useI18n, type MessageKey } from '../../i18n';

const LABEL: Record<string, MessageKey> = {
  7: 'range.7',
  30: 'range.30',
  90: 'range.90',
  all: 'range.all',
};

interface RangeFilterProps<R extends number | 'all'> {
  ranges: readonly R[];
  value: R;
  onChange: (range: R) => void;
}

/** The time-range presets, in the one filter row above everything they scope. */
export function RangeFilter<R extends number | 'all'>({ ranges, value, onChange }: RangeFilterProps<R>) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('range.label')} className="flex rounded-xl border border-line bg-surface-2 p-1">
      {ranges.map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={value === r}
          onClick={() => onChange(r)}
          className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
            value === r ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
          }`}
        >
          {t(LABEL[String(r)]!)}
        </button>
      ))}
    </div>
  );
}
