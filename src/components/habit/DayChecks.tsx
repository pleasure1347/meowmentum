import type { CompletionSource, Habit } from '../../domain/types';
import { openDays } from '../../domain/habitDays';
import { useI18n } from '../../i18n';
import { addDays, type DateStr } from '../../lib/dates';
import { CheckButton } from './CheckButton';

interface DayChecksProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  today: DateStr;
  onToggle: (date: DateStr, done: boolean) => void;
  size?: 'md' | 'lg';
}

/**
 * The open-day check(s) for a habit: just today, or yesterday + today for
 * next-day-confirm habits (yesterday only while it is still confirmable).
 */
export function DayChecks({ habit, days, today, onToggle, size = 'md' }: DayChecksProps) {
  const { t } = useI18n();
  const open = openDays(habit, today);
  const yesterday = addDays(today, -1);
  const showYesterday = open.includes(yesterday);

  if (!showYesterday) {
    const done = days.has(today);
    return (
      <CheckButton
        size={size}
        done={done}
        color={habit.color}
        label={t(done ? 'habit.markUndone' : 'habit.markDone', { name: habit.name, day: t('habit.today') })}
        onToggle={(next) => onToggle(today, next)}
      />
    );
  }

  const cells: { date: DateStr; caption: string }[] = [
    { date: yesterday, caption: t('habit.yesterday') },
    { date: today, caption: t('habit.today') },
  ];
  return (
    <div className="flex items-start gap-2">
      {cells.map(({ date, caption }) => {
        const done = days.has(date);
        return (
          <div key={date} className="flex flex-col items-center gap-1">
            <CheckButton
              size={size === 'lg' ? 'md' : 'sm'}
              done={done}
              color={habit.color}
              hint={date === yesterday && !done}
              label={t(done ? 'habit.markUndone' : 'habit.markDone', { name: habit.name, day: caption })}
              onToggle={(next) => onToggle(date, next)}
            />
            <span className="text-[11px] leading-none text-ink-3">{caption}</span>
          </div>
        );
      })}
    </div>
  );
}
