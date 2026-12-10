import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { playSfx } from '../../audio/sfx';
import { useCompletions, useHabits, useReminderSettings } from '../../db/DbContext';
import { dueReminders } from '../../domain/reminders';
import { useI18n } from '../../i18n';
import { IS_DEMO } from '../../lib/demo';
import { habitLabelNow } from '../../lib/privacy';
import { useToday } from '../../lib/today';
import { useToast } from '../ui/Toast';

const SHOWN_KEY = 'purrsist.remindersShown';

/**
 * Lets UI tests leave reminders off: their result would depend on the time of
 * day the tests run (after 21:30, every screen would get a reminder). The
 * demo has none either.
 */
export const RemindersEnabled = createContext(!IS_DEMO);

/** Local wall-clock time, `HH:MM`. */
const clockNow = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Reminder ids already shown on this device today (other days are dropped). */
function readShown(today: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? 'null') as { date?: unknown; ids?: unknown } | null;
    if (raw?.date === today && Array.isArray(raw.ids)) return new Set(raw.ids.filter((id): id is string => typeof id === 'string'));
  } catch {
    // ignore
  }
  return new Set();
}

function writeShown(today: string, ids: Set<string>) {
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify({ date: today, ids: [...ids] }));
  } catch {
    // ignore
  }
}

/**
 * In-app reminders (SPEC §12): while the app is open, at the daily time (or a
 * habit's own) it says what is still unchecked, once a day per reminder and
 * device. Opened later that day, it catches up once. The note stays until
 * dismissed, with a way to Today.
 */
export function ReminderWatcher() {
  return useContext(RemindersEnabled) ? <Watcher /> : null;
}

function Watcher() {
  const settings = useReminderSettings();
  const habits = useHabits();
  const completions = useCompletions();
  const today = useToday();
  const toast = useToast();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [now, setNow] = useState(clockNow);

  useEffect(() => {
    const tick = () => setNow(clockNow());
    const timer = setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const doneToday = useMemo(
    () => new Set((completions ?? []).filter((c) => c.date === today).map((c) => c.habitId)),
    [completions, today],
  );

  useEffect(() => {
    if (!settings || !habits || !completions) return;
    const shown = readShown(today);
    const due = dueReminders({ settings, habits, doneToday, today, now, shown });
    if (due.length === 0) return;
    for (const r of due) shown.add(r.id);
    // Written before showing, so another tab checking at the same moment skips them.
    writeShown(today, shown);
    for (const r of due) {
      toast({
        message: r.kind === 'daily' ? t('reminder.daily', { n: r.count }) : t('reminder.habit', { name: habitLabelNow(r.habit) }),
        action: { label: t('reminder.go'), onClick: () => navigate('/') },
        persistent: true,
      });
    }
    playSfx('breakDone');
  }, [settings, habits, completions, doneToday, today, now, toast, t, navigate]);

  return null;
}
