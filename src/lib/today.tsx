import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { msUntilNextMidnight, toDateStr, type DateStr } from './dates';

const TodayContext = createContext<DateStr | null>(null);

/**
 * Provides the current local date and flips it at midnight without a reload.
 * Timers can stall while a laptop sleeps, so the date is also re-checked
 * whenever the window regains focus/visibility, plus once a minute.
 */
export function TodayProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState<DateStr>(() => toDateStr(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => setToday((prev) => {
      const now = toDateStr(new Date());
      return now === prev ? prev : now;
    });
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        sync();
        schedule();
      }, msUntilNextMidnight(new Date()) + 250);
    };
    const onWake = () => {
      sync();
      schedule();
    };
    schedule();
    const interval = setInterval(sync, 60_000);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, []);

  return <TodayContext value={today}>{children}</TodayContext>;
}

export function useToday(): DateStr {
  const today = useContext(TodayContext);
  if (today === null) throw new Error('useToday must be used inside <TodayProvider>');
  return today;
}
