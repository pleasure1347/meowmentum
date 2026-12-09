import { useId, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { SLEEP_QUALITIES, sleepMinutes, type SleepRecord } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import { Star } from '../pixel/SleepSprites';
import { Button } from '../ui/Button';
import { hoursText } from './charts/axes';
import { useSleepForm } from './SleepFormProvider';

const PAGE = 30;

/** Every logged night in the range, newest first; a row opens that night's record. */
export function NightList({ records }: { records: readonly SleepRecord[] }) {
  const { t, fmt } = useI18n();
  const openSleepForm = useSleepForm();
  const headingId = useId();
  const [limit, setLimit] = useState(PAGE);
  const newestFirst = [...records].reverse();
  const hidden = newestFirst.length - limit;

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mb-3 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-3">
        {t('sleepPage.listTitle')}
      </h2>
      <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
        {newestFirst.slice(0, limit).map((r) => (
          <li key={r.id} className="border-t border-line first:border-t-0">
            <button
              type="button"
              onClick={() => openSleepForm({ night: r.night })}
              className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2"
            >
              <span className="w-12 shrink-0">
                <span className="block text-sm font-medium tabular-nums text-ink">{fmt.numericDate(r.night)}</span>
                <span className="block text-[12px] text-ink-3">{fmt.weekdayShort(r.night)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm tabular-nums text-ink">
                  {r.bedtime} – {r.wake}
                  <span className="text-ink-2"> · {hoursText(sleepMinutes(r.bedtime, r.wake))}</span>
                </span>
                {r.note ? <span className="block truncate text-[12px] text-ink-3">{r.note}</span> : null}
              </span>
              <span role="img" aria-label={t('sleepPage.qualityAria', { n: r.quality })} className="flex shrink-0 gap-px">
                {SLEEP_QUALITIES.map((q) => (
                  <Star key={q} lit={q <= r.quality} scale={1} />
                ))}
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink-3 transition group-hover:text-ink-2" />
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <div className="mt-3 flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
            {t('sleepPage.showMore', { n: Math.min(PAGE, hidden) })}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
