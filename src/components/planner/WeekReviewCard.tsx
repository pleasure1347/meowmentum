import { useId, useState, type FormEvent } from 'react';
import { CalendarCheck, Check, Clock, Plus } from 'lucide-react';
import { useDb, useFocusSessions, usePlanClasses, usePlanIdeas, usePlanTasks } from '../../db/DbContext';
import { addTask, scheduleIdea } from '../../db/plannerRepo';
import { DomainError, type DomainErrorCode } from '../../domain/errors';
import { blocksFor, DEFAULT_BLOCK, isOpen, MAX_OPEN_TASKS, PLAN_TITLE_MAX, suggestStart, tasksOn } from '../../domain/planner';
import { focusMinutesByTask, isReviewDay, weekReview } from '../../domain/planStats';
import { useI18n, type MessageKey } from '../../i18n';
import { demoScoped } from '../../lib/demo';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useToday } from '../../lib/today';
import { minutesText } from '../focus/format';
import { useReportError } from '../habit/useReportError';
import { Button } from '../ui/Button';
import { useNowMinutes } from './usePlanner';

/** The Monday of the week last looked at; set by "done". */
const REVIEWED_KEY = demoScoped('purrsist.weekReviewed');
const DONE_SHOWN = 5;

function readReviewed(): string | null {
  try {
    return localStorage.getItem(REVIEWED_KEY);
  } catch {
    return null;
  }
}

/**
 * The Sunday review on Today (SPEC §5c): what got done this week, what took
 * longer than planned, and the one thing to start next Monday. Shown all
 * Sunday until "done"; no score, no streak.
 */
export function WeekReviewCard() {
  const today = useToday();
  return isReviewDay(today) ? <Review /> : null;
}

function Review() {
  const db = useDb();
  const tasks = usePlanTasks();
  const classes = usePlanClasses();
  const ideas = usePlanIdeas();
  const sessions = useFocusSessions();
  const today = useToday();
  const now = useNowMinutes();
  const report = useReportError();
  const privateMode = usePrivateMode();
  const { t, fmt } = useI18n();
  const inputId = useId();
  const [reviewed, setReviewed] = useState(readReviewed);
  const [text, setText] = useState('');
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  if (tasks === undefined || classes === undefined || ideas === undefined || sessions === undefined) return null;
  const review = weekReview(tasks, today, focusMinutesByTask(sessions));
  if (reviewed === review.from) return null;

  // The same task done on several days reads as one row: "Report ×3".
  const groups: { title: string; dates: string[] }[] = [];
  for (const x of review.done) {
    const g = groups.find((y) => y.title.trim().toLowerCase() === x.title.trim().toLowerCase());
    if (g) g.dates.push(x.date);
    else groups.push({ title: x.title, dates: [x.date] });
  }
  const shown = groups.slice(0, DONE_SHOWN);
  const hiddenCount = groups.slice(DONE_SHOWN).reduce((n, g) => n + g.dates.length, 0);
  const monday = review.nextMonday;
  const start = suggestStart(blocksFor(monday, tasks, classes), monday, today, now);
  const first = tasksOn(tasks, monday)
    .filter(isOpen)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  const name = (title: string) => (privateMode ? MASK : title);

  const pick = async (title: string, ideaId?: string) => {
    const input = { date: monday, title, start, minutes: DEFAULT_BLOCK };
    setBusy(true);
    try {
      if (ideaId) await scheduleIdea(db, ideaId, input, today);
      else await addTask(db, input, today);
      setText('');
      setError(null);
    } catch (err) {
      if (err instanceof DomainError) setError(err.code);
      else report(err);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void pick(text);
  };

  const dismiss = () => {
    try {
      localStorage.setItem(REVIEWED_KEY, review.from);
    } catch {
      // private browsing: it just shows again next time
    }
    setReviewed(review.from);
  };

  return (
    <section aria-labelledby="week-review" className="mt-3 rounded-2xl border border-line bg-surface px-4 pb-3.5 pt-3.5" data-testid="week-review">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 id="week-review" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <CalendarCheck size={16} className="text-accent" />
          {t('review.title')}
          <span className="text-[12px] font-normal tabular-nums text-ink-3">
            {fmt.numericDate(review.from)}–{fmt.numericDate(review.to)}
          </span>
        </h2>
        <Button size="sm" variant="ghost" onClick={dismiss}>
          {t('review.dismiss')}
        </Button>
      </div>
      <p className="text-[13px] text-ink-2">{review.planned > 0 ? t('review.count', { done: review.done.length, planned: review.planned }) : t('review.unused')}</p>

      {review.planned > 0 ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-1.5 text-[12px] font-medium text-ink-2">{t('review.doneTitle')}</h3>
            {review.done.length === 0 ? (
              <p className="text-[13px] text-ink-3">{t('review.noneDone')}</p>
            ) : (
              <ul className="space-y-1 text-[13px]">
                {shown.map((g) => (
                  <li key={g.title} className="flex items-center gap-2">
                    <Check size={13} className="shrink-0 text-accent" />
                    <span className="min-w-0 truncate text-ink">{name(g.title)}</span>
                    {g.dates.length > 1 ? <span className="shrink-0 text-[12px] font-medium tabular-nums text-ink-2">×{g.dates.length}</span> : null}
                    <span className="ml-auto shrink-0 text-[12px] text-ink-3">{[...new Set(g.dates)].map((d) => fmt.weekdayShort(d)).join(' ')}</span>
                  </li>
                ))}
                {hiddenCount > 0 ? <li className="pl-5 text-[12px] text-ink-3">{t('review.more', { n: hiddenCount })}</li> : null}
              </ul>
            )}
          </div>
          <div>
            <h3 className="mb-1.5 text-[12px] font-medium text-ink-2">{t('review.overTitle')}</h3>
            {review.overran.length > 0 ? (
              <ul className="space-y-1.5 text-[13px]" data-testid="review-overran">
                {review.overran.map((x) => (
                  <li key={x.id} className="flex items-start gap-2">
                    <Clock size={13} className="mt-0.5 shrink-0 text-ink-3" />
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{name(x.title)}</span>
                      <span className="block text-[12px] tabular-nums text-ink-3">
                        {t('review.overRow', { planned: minutesText(t, x.planned), actual: minutesText(t, x.actual) })}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] leading-relaxed text-ink-3">{review.measured > 0 ? t('review.noOver', { n: review.measured }) : t('review.noTimed')}</p>
            )}
          </div>
        </div>
      ) : null}

      <div className="mt-3 border-t border-line pt-3">
        <h3 className="text-[13px] font-semibold text-ink">{t('review.nextTitle')}</h3>
        {first ? (
          <p className="mt-2 flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[13px] text-ink" data-testid="review-next">
            <Check size={14} className="shrink-0 text-accent" />
            {t('review.nextDone', { time: first.start, name: name(first.title) })}
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-[12px] text-ink-3">{t('review.nextHint', { time: start })}</p>
            {ideas.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {ideas.slice(0, 6).map((idea) => (
                  <li key={idea.id} className="min-w-0 max-w-full">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void pick(idea.title, idea.id)}
                      className="flex max-w-full items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[13px] text-ink transition hover:border-accent"
                    >
                      <Plus size={12} className="shrink-0 text-ink-3" />
                      <span className="truncate">{name(idea.title)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <form onSubmit={submit} className="mt-2 flex gap-2">
              <label htmlFor={inputId} className="sr-only">
                {t('review.nextPlaceholder')}
              </label>
              <input
                id={inputId}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
                placeholder={t('review.nextPlaceholder')}
                maxLength={PLAN_TITLE_MAX}
                enterKeyHint="done"
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-[14px] text-ink outline-none transition placeholder:text-ink-3 focus:border-accent pointer-coarse:text-base"
              />
              <Button size="sm" variant="primary" type="submit" disabled={busy}>
                {t('review.nextAdd')}
              </Button>
            </form>
            {error ? (
              <p role="alert" className="mt-1.5 text-[13px] text-danger">
                {t(`error.${error}` as MessageKey, { max: error === 'plan-full' ? MAX_OPEN_TASKS : PLAN_TITLE_MAX })}
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
