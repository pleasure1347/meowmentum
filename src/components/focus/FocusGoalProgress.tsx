import { usePomodoroCount } from '../../db/DbContext';
import { useI18n } from '../../i18n';
import { useToday } from '../../lib/today';

/** "今天番茄 2/4" for a habit with a pomodoro goal (SPEC §3). */
export function FocusGoalProgress({ goal }: { goal: number }) {
  const today = useToday();
  const count = usePomodoroCount(today);
  const { t } = useI18n();
  if (count === undefined) return null;
  return <>{t('habit.focusProgress', { done: count, goal })} · </>;
}
