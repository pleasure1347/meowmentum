import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { playSfx } from '../../audio/sfx';
import { useDb } from '../../db/DbContext';
import { dropTask, moveTask, replanFromNow, setTaskDone, startTask } from '../../db/plannerRepo';
import { useI18n } from '../../i18n';
import { addDays } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { useFocus } from '../focus/FocusProvider';
import { useReportError } from '../habit/useReportError';
import { useToast } from '../ui/Toast';

const minutesNow = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/** Minutes since local midnight, refreshed every 20 s and when the page comes back. */
export function useNowMinutes(): number {
  const [now, setNow] = useState(minutesNow);
  useEffect(() => {
    const tick = () => setNow(minutesNow());
    const timer = setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

/** The planner's one-tap actions, with sounds and friendly errors. */
export function usePlanActions() {
  const db = useDb();
  const today = useToday();
  const report = useReportError();
  const toast = useToast();
  const focus = useFocus();
  const navigate = useNavigate();
  const { t } = useI18n();

  const setDone = useCallback(
    (id: string, done: boolean) => {
      setTaskDone(db, id, done, today)
        .then(() => {
          if (done) playSfx('coin');
        })
        .catch(report);
    },
    [db, today, report],
  );
  const moveTo = useCallback((id: string, date: string) => void moveTask(db, id, date, today).catch(report), [db, today, report]);
  const toTomorrow = useCallback((id: string) => moveTo(id, addDays(today, 1)), [moveTo, today]);
  const drop = useCallback((id: string) => void dropTask(db, id).catch(report), [db, report]);
  const dropAll = useCallback(
    (ids: string[]) => void db.transaction('rw', db.planTasks, async () => { for (const id of ids) await dropTask(db, id); }).catch(report),
    [db, report],
  );
  const replan = useCallback(() => {
    replanFromNow(db, today, minutesNow())
      .then((overflow) => toast({ message: overflow.length > 0 ? t('plan.replanOverflow', { n: overflow.length }) : t('plan.replanned') }))
      .catch(report);
  }, [db, today, toast, t, report]);
  /** Go to the pomodoro, starting one if nothing runs; with a task, its real time starts counting. */
  const startFocus = useCallback(
    (taskId?: string) => {
      if (taskId) startTask(db, taskId).catch(report);
      if (!focus.timer.run && focus.settings) {
        if (taskId) focus.startForTask(taskId);
        else focus.start();
      }
      navigate('/focus');
    },
    [db, report, focus, navigate],
  );

  return useMemo(() => ({ setDone, moveTo, toTomorrow, drop, dropAll, replan, startFocus }), [setDone, moveTo, toTomorrow, drop, dropAll, replan, startFocus]);
}
