import { createContext, useContext, useEffect, useState } from 'react';
import { usePlanClasses, usePlanTasks } from '../../db/DbContext';
import { blocksFor, EVENING_FROM, isTask, suggestStart, tasksOn } from '../../domain/planner';
import { useI18n } from '../../i18n';
import { demoScoped, IS_DEMO } from '../../lib/demo';
import { whenNoDialogOpen } from '../../lib/dialogs';
import { useToday } from '../../lib/today';
import { tourSeen, useTourOpen } from '../guide/tour';
import { BlockFormModal, type BlockForm } from './BlockFormModal';
import { useNowMinutes } from './usePlanner';

const PROMPTED_KEY = demoScoped('purrsist.planPrompted');

/** Lets UI tests leave the morning question off (it depends on the time of day). The demo has a plan already. */
export const PlanPromptEnabled = createContext(!IS_DEMO);

/**
 * The first time Today opens on a day with nothing planned (before the
 * evening), ask for just one thing to start with (SPEC §5c). Skippable, once
 * a day per device, never over another dialog or the welcome tour.
 */
export function DailyPlanPrompt() {
  return useContext(PlanPromptEnabled) ? <Prompt /> : null;
}

function Prompt() {
  const tasks = usePlanTasks();
  const classes = usePlanClasses();
  const today = useToday();
  const now = useNowMinutes();
  const tourOpen = useTourOpen();
  const { t } = useI18n();
  const [form, setForm] = useState<BlockForm | null>(null);

  const due = tasks !== undefined && classes !== undefined && now < EVENING_FROM && !tasksOn(tasks, today).some(isTask);

  useEffect(() => {
    if (!due || tourOpen || !tourSeen() || form) return;
    try {
      if (localStorage.getItem(PROMPTED_KEY) === today) return;
    } catch {
      return;
    }
    return whenNoDialogOpen(() => {
      try {
        localStorage.setItem(PROMPTED_KEY, today);
      } catch {
        // ignore
      }
      setForm({ kind: 'task', date: today, start: suggestStart(blocksFor(today, tasks ?? [], classes ?? []), today, today, now) });
    });
    // Asked once when the day's first view settles; the clock ticking doesn't re-ask.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, tourOpen, today]);

  return form ? <BlockFormModal form={form} title={t('plan.promptTitle')} intro={t('plan.promptBody')} cancelLabel={t('plan.promptSkip')} onClose={() => setForm(null)} /> : null;
}
