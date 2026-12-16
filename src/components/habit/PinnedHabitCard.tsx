import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { habitColorVar } from '../../domain/habitColors';
import type { HabitSummary } from '../../domain/streak';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { FocusGoalProgress } from '../focus/FocusGoalProgress';
import { DayChecks } from './DayChecks';
import { HabitName } from './HabitName';

interface PinnedHabitCardProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  summary: HabitSummary;
  today: DateStr;
  onToggle: (date: DateStr, done: boolean) => void;
}

/** The pinned habit, shown big: 坚持了 N 天. */
export function PinnedHabitCard({ habit, days, summary, today, onToggle }: PinnedHabitCardProps) {
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();
  const color = habitColorVar(habit.color);

  return (
    <section className="relative rounded-3xl border border-line bg-surface px-5 py-4 sm:px-6">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
        <div className="absolute -right-20 -top-24 size-64 rounded-full opacity-20 blur-3xl" style={{ background: color }} />
      </div>
      <div className="relative flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-2">{t('pinned.label')}</p>
          <p className="mt-1 flex items-baseline gap-2" aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={summary.current}
                className="pixel pixel-48 text-ink"
                initial={reduceMotion ? false : { y: 18, opacity: 0, scale: 0.9 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: -18, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              >
                {summary.current}
              </motion.span>
            </AnimatePresence>
            <span className="pixel pixel-24 text-ink-2">{t('pinned.unit', { n: summary.current })}</span>
          </p>
          <Link to={`/habit/${habit.id}`} className="mt-2 flex min-w-0 items-center gap-2 rounded-md font-medium text-ink">
            <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
            <HabitName habit={habit} className="truncate" />
          </Link>
          <p className="mt-0.5 text-[13px] text-ink-3">
            {habit.autoCheck === 'focus' && habit.focusGoal !== null ? <FocusGoalProgress goal={habit.focusGoal} /> : null}
            {t('pinned.best', { n: summary.best })}
          </p>
        </div>
        <DayChecks habit={habit} days={days} today={today} onToggle={onToggle} size="lg" />
      </div>
    </section>
  );
}
