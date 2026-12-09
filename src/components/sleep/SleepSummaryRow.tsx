import { ChevronRight } from 'lucide-react';
import { useSleepRecords } from '../../db/DbContext';
import { lastNight, SLEEP_FISH, sleepMinutes } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import { useToday } from '../../lib/today';
import { Fish } from '../pixel/Fish';
import { Moon } from '../pixel/SleepSprites';
import { formatHours } from './format';
import { useSleepForm } from './SleepFormProvider';

/** Today's one-line sleep summary (SPEC §5): last night, or a nudge to record it. */
export function SleepSummaryRow() {
  const today = useToday();
  const records = useSleepRecords();
  const openSleepForm = useSleepForm();
  const { t } = useI18n();
  if (records === undefined) return null;

  const night = lastNight(today);
  const record = records.find((r) => r.night === night);
  return (
    <button
      type="button"
      onClick={() => openSleepForm({ night })}
      className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left transition hover:border-line-strong hover:bg-surface-2"
    >
      <Moon scale={2} className="shrink-0" />
      <span className={`min-w-0 flex-1 truncate text-sm ${record ? 'text-ink' : 'text-ink-2'}`}>
        {record
          ? t('sleep.summary', { hours: formatHours(sleepMinutes(record.bedtime, record.wake)), bedtime: record.bedtime })
          : t('sleep.summaryMissing')}
      </span>
      {record ? (
        <span className="flex shrink-0 items-center gap-0.5 text-[13px] text-ink-3 transition group-hover:text-ink-2">
          {t('sleep.edit')}
          <ChevronRight size={14} />
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-[13px] font-medium text-on-accent">
          {t('sleep.recordNow')}
          <span className="sr-only">{t('sleep.earnHint', { fish: SLEEP_FISH })}</span>
          <span aria-hidden className="flex items-center gap-0.5">
            +{SLEEP_FISH}
            <Fish scale={1} />
          </span>
        </span>
      )}
    </button>
  );
}
