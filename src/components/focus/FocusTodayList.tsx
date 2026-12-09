import { useId } from 'react';
import { isFinished, MINUTE, type FocusSession } from '../../domain/focus';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { minutesText } from './format';

/** Today's pomodoros, newest first: the finished ones and the given-up ones (SPEC §6). */
export function FocusTodayList({ sessions, today }: { sessions: readonly FocusSession[]; today: DateStr }) {
  const { t, fmt } = useI18n();
  const headingId = useId();
  const todays = sessions.filter((s) => s.date === today).sort((a, b) => b.startedAt - a.startedAt);
  const finished = todays.filter(isFinished);
  const minutes = finished.reduce((sum, s) => sum + s.focusedMs, 0) / MINUTE;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 id={headingId} className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">
          {t('focus.todayTitle')}
        </h2>
        <p className="text-[13px] text-ink-2">
          {finished.length > 0 ? t('focus.todaySummary', { n: finished.length, duration: minutesText(t, minutes) }) : t('focus.todayEmpty')}
        </p>
      </div>
      {todays.length > 0 ? (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {todays.map((s) => {
            const done = s.status === 'completed';
            return (
              <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span aria-hidden className={`size-2 shrink-0 rounded-full ${done ? 'bg-accent' : 'border border-line-strong'}`} />
                <span className="tabular-nums text-ink">
                  {fmt.clock(s.startedAt)}–{fmt.clock(s.endedAt)}
                </span>
                <span className="text-ink-2">{minutesText(t, s.focusedMs / MINUTE)}</span>
                <span className={`ml-auto text-[13px] ${done ? 'text-ink-2' : 'text-ink-3'}`}>
                  {t(done ? 'focus.sessionDone' : 'focus.sessionAbandoned')}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
