import { useCallback, useState, type ReactNode } from 'react';
import { useDb } from '../../db/DbContext';
import { setDayDone } from '../../db/completionsRepo';
import { classifyDay } from '../../domain/habitDays';
import type { Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/Toast';
import { useReportError } from './useReportError';

type Pending = { kind: 'backfill' | 'unmark'; habit: Habit; date: DateStr };

/**
 * One entry point for checking/unchecking any habit-day. Open days toggle
 * immediately; closed past days ask first (backfill, or removing a record).
 * Render the returned `dialog` somewhere in the component.
 */
export function useDayToggle(): { toggleDay: (habit: Habit, date: DateStr, done: boolean) => void; dialog: ReactNode } {
  const db = useDb();
  const today = useToday();
  const { t, fmt } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const [pending, setPending] = useState<Pending | null>(null);

  const toggleDay = useCallback(
    (habit: Habit, date: DateStr, done: boolean) => {
      const kind = classifyDay(habit, date, today);
      if (kind === 'past') {
        setPending({ kind: done ? 'backfill' : 'unmark', habit, date });
        return;
      }
      setDayDone(db, habit.id, date, done, today).catch(reportError);
    },
    [db, today, reportError],
  );

  const dialog = pending ? (
    <ConfirmDialog
      title={t(pending.kind === 'backfill' ? 'backfill.title' : 'unmark.title', { date: fmt.monthDay(pending.date) })}
      body={t(pending.kind === 'backfill' ? 'backfill.body' : 'unmark.body')}
      confirmLabel={t(pending.kind === 'backfill' ? 'backfill.confirm' : 'unmark.confirm')}
      tone={pending.kind === 'backfill' ? 'primary' : 'danger'}
      onClose={() => setPending(null)}
      onConfirm={async () => {
        try {
          await setDayDone(db, pending.habit.id, pending.date, pending.kind === 'backfill', today);
          if (pending.kind === 'backfill') toast({ message: t('backfill.done', { date: fmt.monthDay(pending.date) }) });
        } catch (error) {
          reportError(error);
        }
      }}
    />
  ) : null;

  return { toggleDay, dialog };
}
