import { PageHelp } from '../components/guide/PageHelp';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { RangeFilter } from '../components/charts/RangeFilter';
import { DailyFocusChart, HourFocusChart, WeeklyFocusChart } from '../components/focus/charts/FocusCharts';
import { useFocus } from '../components/focus/FocusProvider';
import { FocusStats } from '../components/focus/FocusStats';
import { FocusTimerCard } from '../components/focus/FocusTimerCard';
import { FocusTodayList } from '../components/focus/FocusTodayList';
import { Tomato } from '../components/pixel/Tomato';
import { Button } from '../components/ui/Button';
import { useFocusSessions } from '../db/DbContext';
import {
  FOCUS_RANGES,
  focusByDay,
  focusByHour,
  focusByWeek,
  focusRangeDays,
  isFinished,
  summarizeFocus,
  type FocusRange,
} from '../domain/focus';
import { useI18n } from '../i18n';
import { diffDays } from '../lib/dates';
import { useToday } from '../lib/today';

export function FocusPage() {
  const sessions = useFocusSessions();
  const { settings } = useFocus();
  const today = useToday();
  const { t } = useI18n();
  const statsId = useId();
  const [range, setRange] = useState<FocusRange>(30);

  if (sessions === undefined || settings === undefined) return null;

  const { from, to } = focusRangeDays(sessions, range, today);
  const summary = summarizeFocus(sessions, from, to);
  const days = diffDays(to, from) + 1;
  const weeks = focusByWeek(sessions, from, to);
  // A one-bar chart says less than the tiles above it.
  const showDaily = days >= 2;
  const showWeekly = weeks.length >= 3;

  return (
    <>
      <header className="mb-6">
        <p className="text-[13px] text-ink-2">
          {t('focus.settingsLine', {
            focus: settings.focusMinutes,
            short: settings.shortBreakMinutes,
            long: settings.longBreakMinutes,
            every: settings.longBreakEvery,
          })}
          {' · '}
          <Link
            to="/settings#focus"
            className="underline decoration-line-strong underline-offset-4 transition hover:text-ink hover:decoration-ink-3"
          >
            {t('focus.changeSettings')}
          </Link>
        </p>
        <div className="mt-1 flex items-center gap-2">
          <h1 className="pixel pixel-36 text-ink">{t('nav.focus')}</h1>
          <PageHelp page="focus" />
        </div>
      </header>

      <div className="flex flex-col gap-8">
        <FocusTimerCard />
        <FocusTodayList sessions={sessions} today={today} />

        <section aria-labelledby={statsId}>
          <h2 id={statsId} className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-3">
            {t('focus.statsLabel')}
          </h2>
          {!sessions.some(isFinished) ? (
            <div className="flex flex-col items-center rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
              <Tomato scale={4} />
              <p className="mt-4 max-w-xs text-sm text-ink-2">{t('focus.statsEmpty')}</p>
            </div>
          ) : (
            <>
              {/* One filter row above everything it scopes: tiles and charts. */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <RangeFilter ranges={FOCUS_RANGES} value={range} onChange={setRange} />
                <p className="text-[13px] text-ink-3">{t('focus.pomodorosInRange', { n: summary.pomodoros })}</p>
              </div>
              {summary.pomodoros === 0 ? (
                <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
                  <p className="text-sm text-ink-2">{t('focus.emptyRange')}</p>
                  <Button size="sm" className="mt-4" onClick={() => setRange('all')}>
                    {t('range.showAll')}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <FocusStats summary={summary} days={days} />
                  {showDaily ? <DailyFocusChart days={focusByDay(sessions, from, to)} /> : null}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {showWeekly ? <WeeklyFocusChart weeks={weeks} /> : null}
                    <HourFocusChart hours={focusByHour(sessions, from, to)} className={showWeekly ? undefined : 'sm:col-span-2'} />
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
