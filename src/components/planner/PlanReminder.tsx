import { useContext, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { playSfx } from '../../audio/sfx';
import { usePlanTasks } from '../../db/DbContext';
import { isOpen } from '../../domain/planner';
import { toMinutes } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useToday } from '../../lib/today';
import { RemindersEnabled } from '../reminders/ReminderWatcher';
import { useToast } from '../ui/Toast';
import { useNowMinutes } from './usePlanner';

const SHOWN_KEY = 'purrsist.planShown';

function readShown(today: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? 'null') as { date?: unknown; ids?: unknown } | null;
    if (raw?.date === today && Array.isArray(raw.ids)) return new Set(raw.ids.filter((id): id is string => typeof id === 'string'));
  } catch {
    // ignore
  }
  return new Set();
}

/**
 * In-app nudge when a planned task's time comes (SPEC §5c): while the app is
 * open, once per task and device. Opened in the middle of a block, it still
 * says so; a block already over says nothing (the Today card shows it).
 * iPhone notifications come later (step 2c).
 */
export function PlanReminder() {
  return useContext(RemindersEnabled) ? <Watcher /> : null;
}

function Watcher() {
  const tasks = usePlanTasks();
  const today = useToday();
  const now = useNowMinutes();
  const toast = useToast();
  const navigate = useNavigate();
  const privateMode = usePrivateMode();
  const { t } = useI18n();

  useEffect(() => {
    if (!tasks) return;
    const shown = readShown(today);
    const due = tasks.filter((x) => x.date === today && isOpen(x) && !shown.has(x.id) && toMinutes(x.start) <= now && now < toMinutes(x.start) + x.minutes);
    if (due.length === 0) return;
    for (const x of due) shown.add(x.id);
    try {
      localStorage.setItem(SHOWN_KEY, JSON.stringify({ date: today, ids: [...shown] }));
    } catch {
      // ignore
    }
    for (const x of due) {
      toast({ message: t('plan.reminder', { name: privateMode ? MASK : x.title }), action: { label: t('plan.reminderGo'), onClick: () => navigate('/') }, persistent: true });
    }
    playSfx('breakDone');
  }, [tasks, today, now, toast, t, navigate, privateMode]);

  return null;
}
