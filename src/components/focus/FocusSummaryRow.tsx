import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { useFocusSessions } from '../../db/DbContext';
import { FOCUS_FISH, formatClock, isFinished, MINUTE, remainingMs } from '../../domain/focus';
import { useI18n } from '../../i18n';
import { useToday } from '../../lib/today';
import { Fish } from '../pixel/Fish';
import { Tomato } from '../pixel/Tomato';
import { useFocus, useFocusNow } from './FocusProvider';
import { minutesText } from './format';

/** Today's one-line focus summary: the running clock, today's pomodoros, or a nudge to start. */
export function FocusSummaryRow() {
  const { timer } = useFocus();
  const now = useFocusNow();
  const today = useToday();
  const sessions = useFocusSessions();
  const { t } = useI18n();
  if (sessions === undefined) return null;

  const run = timer.run;
  const finished = sessions.filter((s) => s.date === today && isFinished(s));
  let text: string;
  if (run) {
    const clock = formatClock(remainingMs(run, now));
    text = t(run.phase !== 'focus' ? 'focus.rowBreak' : run.pausedAt !== null ? 'focus.rowPaused' : 'focus.rowFocus', { clock });
  } else if (finished.length > 0) {
    const minutes = finished.reduce((sum, s) => sum + s.focusedMs, 0) / MINUTE;
    text = t('focus.todaySummary', { n: finished.length, duration: minutesText(t, minutes) });
  } else {
    text = t('focus.todayEmpty');
  }

  return (
    <Link
      to="/focus"
      className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left transition hover:border-line-strong hover:bg-surface-2"
    >
      <Tomato scale={2} className="shrink-0" />
      <span className={`min-w-0 flex-1 truncate text-sm ${run || finished.length > 0 ? 'text-ink' : 'text-ink-2'} ${run ? 'tabular-nums' : ''}`}>
        {text}
      </span>
      {run || finished.length > 0 ? (
        <span className="flex shrink-0 items-center gap-0.5 text-[13px] text-ink-3 transition group-hover:text-ink-2">
          {t(run ? 'focus.rowOpen' : 'focus.rowGo')}
          <ChevronRight size={14} />
        </span>
      ) : (
        <span className="flex shrink-0 items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 text-[13px] font-medium text-on-accent">
          {t('focus.rowGo')}
          <span className="sr-only">{t('focus.earnHint', { fish: FOCUS_FISH })}</span>
          <span aria-hidden className="flex items-center gap-0.5">
            +{FOCUS_FISH}
            <Fish scale={1} />
          </span>
        </span>
      )}
    </Link>
  );
}
