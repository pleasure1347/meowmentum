import { useId, type CSSProperties } from 'react';
import { habitColorVar } from '../../domain/habitColors';
import { rateValue, recentRate } from '../../domain/stats';
import type { Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';

/** 近 7 / 30 / 365 天 (SPEC §9). */
export const RECENT_DAYS = [7, 30, 365] as const;

interface RateMetersProps {
  habit: Habit;
  done: ReadonlySet<DateStr>;
  today: DateStr;
  className?: string;
}

/**
 * Meter list of the recent completion rates: a name, the figure and a bar per
 * row. The track is a pale step of the habit's own color; the numbers are text,
 * so the card is its own table.
 */
export function RateMeters({ habit, done, today, className = '' }: RateMetersProps) {
  const { t, fmt } = useI18n();
  const titleId = useId();
  const style = { '--hc': habitColorVar(habit.color) } as CSSProperties;
  return (
    <section aria-labelledby={titleId} style={style} className={`min-w-0 rounded-2xl border border-line bg-surface p-4 ${className}`}>
      <h2 id={titleId} className="text-[15px] font-semibold text-ink">
        {t('rates.title')}
      </h2>
      <p className="mt-0.5 text-[12px] text-ink-3">{t('rates.sub')}</p>
      <ul className="mt-4 flex flex-col gap-4">
        {RECENT_DAYS.map((n) => {
          const rate = recentRate(habit, done, today, n);
          const value = rateValue(rate);
          return (
            <li key={n}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-ink-2">{t('stats.recent', { n })}</span>
                <span className="flex items-baseline gap-2">
                  <span className="text-[12px] tabular-nums text-ink-3">{t('rates.days', { done: rate.done, counted: rate.counted })}</span>
                  <span className="text-[15px] font-semibold text-ink">{value === null ? '—' : fmt.percent(value)}</span>
                </span>
              </div>
              <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--hc)_20%,transparent)]">
                <div className="h-full rounded-full bg-[var(--hc)]" style={{ width: `${(value ?? 0) * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
