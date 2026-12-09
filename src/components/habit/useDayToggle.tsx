import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { playSfx } from '../../audio/sfx';
import { useDb, usePomodoroCount, useWallet } from '../../db/DbContext';
import { syncFocusHabits } from '../../db/focusRepo';
import { buyCard } from '../../db/economyRepo';
import { buyCardBlock, CARD_PRICE } from '../../domain/economy';
import { setDayDone } from '../../db/completionsRepo';
import { classifyDay } from '../../domain/habitDays';
import type { Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { useSleepForm } from '../sleep/SleepFormProvider';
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
  const wallet = useWallet();
  const openSleepForm = useSleepForm();
  const navigate = useNavigate();
  const pomodorosToday = usePomodoroCount(today);

  const toggleDay = useCallback(
    (habit: Habit, date: DateStr, done: boolean) => {
      // The 早睡 habit follows the sleep records: its check opens that night's record.
      if (habit.autoCheck === 'sleep') {
        if (date >= today) toast({ message: t('sleep.tonightLater') });
        else openSleepForm({ night: date });
        return;
      }
      // A pomodoro-goal habit follows the pomodoros (SPEC §3): finishing the goal checks the day.
      if (habit.autoCheck === 'focus') {
        if (!done) toast({ message: t('focus.habitUncheck') });
        else if (date !== today) toast({ message: t('focus.habitPast') });
        else {
          const left = Math.max(0, (habit.focusGoal ?? 0) - (pomodorosToday ?? 0));
          // Goal already met but unchecked (e.g. just unarchived): check it now.
          if (left === 0) syncFocusHabits(db, today, today).catch(reportError);
          else toast({ message: t('focus.habitNeedMore', { n: left }), action: { label: t('focus.habitGo'), onClick: () => navigate('/focus') } });
        }
        return;
      }
      const kind = classifyDay(habit, date, today);
      if (kind === 'past') {
        // A backfill needs a card; with none and no fish to buy one, explain instead of asking.
        if (done && wallet && wallet.cards < 1 && buyCardBlock(wallet) !== null) {
          toast({ message: t('backfill.needCard', { price: CARD_PRICE }), tone: 'error' });
          return;
        }
        setPending({ kind: done ? 'backfill' : 'unmark', habit, date });
        return;
      }
      setDayDone(db, habit.id, date, done, today).then(() => playSfx(done ? 'check' : 'uncheck'), reportError);
    },
    [db, today, reportError, wallet, toast, t, openSleepForm, navigate, pomodorosToday],
  );

  const needsPurchase = pending?.kind === 'backfill' && (wallet?.cards ?? 0) < 1;

  const dialog = pending ? (
    <ConfirmDialog
      title={t(pending.kind === 'backfill' ? 'backfill.title' : 'unmark.title', { date: fmt.monthDay(pending.date) })}
      body={pending.kind === 'backfill' ? t('backfill.body', { cards: wallet?.cards ?? 0 }) : t('unmark.body')}
      confirmLabel={
        pending.kind === 'backfill'
          ? needsPurchase
            ? t('backfill.buyAndConfirm', { price: CARD_PRICE })
            : t('backfill.confirm')
          : t('unmark.confirm')
      }
      tone={pending.kind === 'backfill' ? 'primary' : 'danger'}
      onClose={() => setPending(null)}
      onConfirm={async () => {
        try {
          if (needsPurchase) await buyCard(db, today);
          await setDayDone(db, pending.habit.id, pending.date, pending.kind === 'backfill', today);
          playSfx(pending.kind === 'backfill' ? 'check' : 'uncheck');
          if (pending.kind === 'backfill') toast({ message: t('backfill.done', { date: fmt.monthDay(pending.date) }) });
        } catch (error) {
          reportError(error);
        }
      }}
    />
  ) : null;

  return { toggleDay, dialog };
}
