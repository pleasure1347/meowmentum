import { useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { habitColorVar, habitOnColorVar } from '../../domain/habitColors';
import { classifyDay, type DayKind } from '../../domain/habitDays';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n, type MessageKey } from '../../i18n';
import { addDays, addMonths, firstOfMonth, monthGrid, parts, type DateStr } from '../../lib/dates';
import { IconButton } from '../ui/Button';

/** Any Monday, used only to render localized weekday initials (Mon → Sun). */
const A_MONDAY = '2026-12-07';

type CellState = 'done' | 'next-day' | 'backfill' | 'missed' | 'open' | 'future' | 'before-start';

function cellState(kind: DayKind, source: CompletionSource | undefined): CellState {
  if (kind === 'future' || kind === 'before-start') return kind;
  if (source === 'backfill') return 'backfill';
  if (source === 'next-day') return 'next-day';
  if (source) return 'done';
  return kind === 'past' ? 'missed' : 'open';
}

const TOOLTIP: Record<CellState, MessageKey> = {
  done: 'day.done',
  'next-day': 'day.nextDay',
  backfill: 'day.backfill',
  missed: 'day.missed',
  open: 'day.open',
  future: 'day.future',
  'before-start': 'day.beforeStart',
};

interface MonthCalendarProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  today: DateStr;
  onToggle: (date: DateStr, done: boolean) => void;
}

/** One month of a habit: filled = done, hollow = backfilled, muted = missed, dashed = open. */
export function MonthCalendar({ habit, days, today, onToggle }: MonthCalendarProps) {
  const { t, fmt } = useI18n();
  const [month, setMonth] = useState(() => firstOfMonth(today));
  const minMonth = firstOfMonth(habit.startDate < today ? habit.startDate : today);
  const maxMonth = firstOfMonth(today);
  const weeks = monthGrid(month);
  const style = { '--hc': habitColorVar(habit.color), '--hc-ink': habitOnColorVar(habit.color) } as CSSProperties;
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => fmt.weekdayNarrow(addDays(A_MONDAY, i)));

  return (
    <div style={style}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="pixel pixel-24 text-ink">{fmt.monthTitle(month)}</h3>
        <div className="flex gap-1">
          <IconButton label={t('detail.prevMonth')} disabled={month <= minMonth} onClick={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft size={18} />
          </IconButton>
          <IconButton label={t('detail.nextMonth')} disabled={month >= maxMonth} onClick={() => setMonth(addMonths(month, 1))}>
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
              const state = cellState(classifyDay(habit, date, today), days.get(date));
              return (
                <DayCell
                  key={date}
                  date={date}
                  column={di}
                  isToday={date === today}
                  state={state}
                  label={`${fmt.monthDay(date)} · ${t(TOOLTIP[state])}`}
                  onToggle={onToggle}
                />
              );
            })}
          </div>
        ))}
      </div>

      <Legend />
    </div>
  );
}

function DayCell({
  date,
  column,
  isToday,
  state,
  label,
  onToggle,
}: {
  date: DateStr;
  /** 0 = Monday … 6 = Sunday; edge columns anchor their tooltip inward so it never overflows. */
  column: number;
  isToday: boolean;
  state: CellState;
  label: string;
  onToggle: (date: DateStr, done: boolean) => void;
}) {
  const disabled = state === 'future' || state === 'before-start';
  const filled = state === 'done' || state === 'next-day';
  const recorded = filled || state === 'backfill';

  const look: Record<CellState, string> = {
    done: 'bg-[var(--hc)] text-[var(--hc-ink)] font-semibold',
    'next-day': 'bg-[var(--hc)] text-[var(--hc-ink)] font-semibold',
    backfill: 'bg-transparent text-ink font-semibold shadow-[inset_0_0_0_2px_var(--hc)]',
    missed: 'bg-surface-3 text-ink-3 hover:bg-line-strong',
    open: 'bg-transparent text-ink border border-dashed border-line-strong hover:border-[var(--hc)]',
    future: 'text-ink-3/50',
    'before-start': 'text-ink-3/50',
  };

  return (
    <div role="gridcell" className="group relative">
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-pressed={disabled ? undefined : recorded}
        onClick={() => onToggle(date, !recorded)}
        className={`relative grid h-11 w-full place-items-center rounded-md sm:h-12 text-[13px] tabular-nums transition ${look[state]}`}
      >
        {Number(parts(date).day)}
        {isToday ? (
          <span aria-hidden className="absolute bottom-1 h-[3px] w-3 rounded-full bg-current opacity-70" />
        ) : null}
      </button>
      {/* Visual twin of the button's aria-label, so hidden from screen readers. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute bottom-full z-10 mb-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-surface-3 px-2 py-1 text-[12px] text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 ${
          column <= 1 ? 'left-0' : column >= 5 ? 'right-0' : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {label}
      </span>
    </div>
  );
}

function Legend() {
  const { t } = useI18n();
  const items: { key: MessageKey; swatch: string }[] = [
    { key: 'legend.done', swatch: 'bg-[var(--hc)]' },
    { key: 'legend.backfill', swatch: 'shadow-[inset_0_0_0_2px_var(--hc)]' },
    { key: 'legend.missed', swatch: 'bg-surface-3' },
    { key: 'legend.open', swatch: 'border border-dashed border-line-strong' },
  ];
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-ink-2">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <span aria-hidden className={`inline-block size-3.5 rounded-[4px] ${item.swatch}`} />
          {t(item.key)}
        </li>
      ))}
    </ul>
  );
}
