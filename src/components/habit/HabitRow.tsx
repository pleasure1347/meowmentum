import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { habitColorVar } from '../../domain/habitColors';
import { dueDay } from '../../domain/habitDays';
import type { HabitSummary } from '../../domain/streak';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { FocusGoalProgress } from '../focus/FocusGoalProgress';
import { DayChecks } from './DayChecks';
import { HabitName } from './HabitName';

interface HabitRowProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  summary: HabitSummary;
  today: DateStr;
  onToggle: (date: DateStr, done: boolean) => void;
  dragHandle?: ReactNode;
}

export function HabitRow({ habit, days, summary, today, onToggle, dragHandle }: HabitRowProps) {
  const { t } = useI18n();
  const doneToday = days.has(dueDay(habit, today));
  return (
    <div
      className={`group flex items-center gap-2 rounded-2xl border bg-surface py-2.5 pl-1.5 pr-3 transition-colors sm:gap-3 ${
        doneToday ? 'border-line' : 'border-line hover:border-line-strong'
      }`}
    >
      {dragHandle}
      <span aria-hidden className="h-9 w-1 shrink-0 rounded-full" style={{ background: habitColorVar(habit.color) }} />
      <Link
        to={`/habit/${habit.id}`}
        aria-label={t('habit.openDetail', { name: habit.name })}
        className="min-w-0 flex-1 rounded-lg py-0.5 pl-1"
      >
        <p className={`truncate font-medium transition-colors ${doneToday ? 'text-ink-2' : 'text-ink'}`}><HabitName habit={habit} /></p>
        <p className="truncate text-[13px] text-ink-3">
          {habit.autoCheck === 'focus' && habit.focusGoal !== null ? <FocusGoalProgress goal={habit.focusGoal} /> : null}
          {t('habit.streakMeta', { current: summary.current, best: summary.best })}
        </p>
      </Link>
      <DayChecks habit={habit} days={days} today={today} onToggle={onToggle} />
    </div>
  );
}
