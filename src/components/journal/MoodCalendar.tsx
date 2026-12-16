import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { JournalEntry } from '../../domain/journal';
import { moodCounts, MOOD_LEVELS } from '../../domain/journal';
import { useI18n } from '../../i18n';
import { addDays, addMonths, firstOfMonth, monthGrid, parts, type DateStr } from '../../lib/dates';
import { IconButton } from '../ui/Button';
import { MoodFace } from './MoodFace';
import { moodLabel } from './MoodPicker';

/** Any Monday, used only to render localized weekday initials (Mon → Sun). */
const A_MONDAY = '2026-12-07';

interface MoodCalendarProps {
  month: DateStr;
  onMonth: (month: DateStr) => void;
  entries: ReadonlyMap<DateStr, JournalEntry>;
  selected: DateStr;
  today: DateStr;
  onSelect: (date: DateStr) => void;
}

/** One month of moods: a face for each recorded day, a dot for a journal without a mood. */
export function MoodCalendar({ month, onMonth, entries, selected, today, onSelect }: MoodCalendarProps) {
  const { t, fmt } = useI18n();
  const weeks = monthGrid(month);
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => fmt.weekdayNarrow(addDays(A_MONDAY, i)));
  const counts = moodCounts([...entries.values()], month.slice(0, 7));

  return (
    <section aria-labelledby="mood-month" className="rounded-3xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="mood-month" className="pixel pixel-24 text-ink">
          {fmt.monthTitle(month)}
        </h2>
        <div className="flex gap-1">
          <IconButton label={t('detail.prevMonth')} onClick={() => onMonth(addMonths(month, -1))}>
            <ChevronLeft size={18} />
          </IconButton>
          <IconButton label={t('detail.nextMonth')} disabled={month >= firstOfMonth(today)} onClick={() => onMonth(addMonths(month, 1))}>
            <ChevronRight size={18} />
          </IconButton>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-ink-3" aria-hidden>
        {weekdayLabels.map((label, i) => (
          <span key={i} className="pb-1">
            {label}
          </span>
        ))}
      </div>
      <div role="grid" aria-label={fmt.monthTitle(month)} className="grid gap-1">
        {weeks.map((week, wi) => (
          <div role="row" key={wi} className="grid grid-cols-7 gap-1">
            {week.map((date, di) => {
              if (date === null) return <span key={di} role="gridcell" aria-hidden />;
              const entry = entries.get(date);
              const isSelected = date === selected;
              const future = date > today;
              const label = [
                fmt.monthDay(date),
                entry?.mood ? t(moodLabel(entry.mood)) : null,
                entry?.text ? t('journal.hasText') : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <div role="gridcell" key={date}>
                  <button
                    type="button"
                    disabled={future}
                    aria-label={label}
                    aria-current={isSelected ? 'date' : undefined}
                    onClick={() => onSelect(date)}
                    className={`relative flex h-12 w-full flex-col items-center justify-center rounded-lg text-[11px] tabular-nums transition sm:h-14 ${
                      isSelected ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]' : future ? 'text-ink-3/50' : 'hover:bg-surface-2'
                    } ${date === today ? 'font-semibold text-ink' : 'text-ink-3'}`}
                  >
                    {entry?.mood ? (
                      <>
                        <MoodFace level={entry.mood} scale={2} />
                        <span className="mt-0.5 leading-none">{Number(parts(date).day)}</span>
                      </>
                    ) : (
                      <>
                        <span className="leading-none">{Number(parts(date).day)}</span>
                        {entry?.text ? <span aria-hidden className="mt-1 size-1.5 rounded-full bg-accent" /> : null}
                      </>
                    )}
                    {entry?.mood && entry.text ? (
                      <span aria-hidden className="absolute right-1 top-1 size-1.5 rounded-full bg-accent" />
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
        <span className="text-[12px] text-ink-3">{t('journal.monthMoods')}</span>
        {MOOD_LEVELS.map((level) => (
          <span key={level} className="flex items-center gap-1 text-[13px] tabular-nums text-ink-2" title={t(moodLabel(level))}>
            <MoodFace level={level} scale={2} title={t(moodLabel(level))} />
            {counts[level - 1]}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-[12px] text-ink-3">
          <span aria-hidden className="size-1.5 rounded-full bg-accent" />
          {t('journal.dotLegend')}
        </span>
      </div>
    </section>
  );
}
