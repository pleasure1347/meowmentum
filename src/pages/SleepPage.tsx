import { useState } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Moon } from '../components/pixel/SleepSprites';
import { DebtChart } from '../components/sleep/charts/DebtChart';
import { DurationChart } from '../components/sleep/charts/DurationChart';
import { HistogramChart } from '../components/sleep/charts/HistogramChart';
import { MonthlyChart, monthsLogged } from '../components/sleep/charts/MonthlyChart';
import { ScatterChart } from '../components/sleep/charts/ScatterChart';
import { TimelineChart } from '../components/sleep/charts/TimelineChart';
import { WeekdayChart } from '../components/sleep/charts/WeekdayChart';
import { formatHours } from '../components/sleep/format';
import { NightList } from '../components/sleep/NightList';
import { useSleepForm } from '../components/sleep/SleepFormProvider';
import { SleepStats } from '../components/sleep/SleepStats';
import { Button } from '../components/ui/Button';
import { useSleepGoal, useSleepRecords } from '../db/DbContext';
import { lastNight, recordsInRange, SLEEP_RANGES, type SleepRange } from '../domain/sleep';
import { useI18n, type MessageKey } from '../i18n';
import { addDays } from '../lib/dates';
import { useToday } from '../lib/today';

const RANGE_LABEL: Record<string, MessageKey> = {
  7: 'sleepPage.range7',
  30: 'sleepPage.range30',
  90: 'sleepPage.range90',
  all: 'sleepPage.rangeAll',
};

export function SleepPage() {
  const records = useSleepRecords();
  const goal = useSleepGoal();
  const today = useToday();
  const openSleepForm = useSleepForm();
  const { t } = useI18n();
  const [range, setRange] = useState<SleepRange>(30);

  if (records === undefined || goal === undefined) return null;

  const last = lastNight(today);
  const recordNight = () => openSleepForm({ night: last, nightEditable: true });
  const inRange = recordsInRange(records, range, today).filter((r) => r.night <= last);
  // Fixed windows show their empty nights too; "all" starts at the first logged night.
  const first = range === 'all' ? (inRange[0]?.night ?? last) : addDays(today, -range);
  const axis = { goal, first, last };
  const showMonthly = monthsLogged(inRange) >= 2;

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-2">
            {t('sleepPage.goal', { bedtime: goal.bedtime, hours: formatHours(goal.minutes) })}
            {' · '}
            <Link
              to="/settings#sleep"
              className="underline decoration-line-strong underline-offset-4 transition hover:text-ink hover:decoration-ink-3"
            >
              {t('sleepPage.changeGoal')}
            </Link>
          </p>
          <h1 className="pixel pixel-36 mt-1 text-ink">{t('nav.sleep')}</h1>
        </div>
        {records.length > 0 ? (
          <Button variant="primary" onClick={recordNight}>
            <Plus size={18} />
            {t('sleep.recordTitle')}
          </Button>
        ) : null}
      </header>

      {records.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
          <Moon scale={4} />
          <h2 className="mt-5 text-lg font-semibold text-ink">{t('sleepPage.emptyTitle')}</h2>
          <p className="mt-1.5 max-w-xs text-sm text-ink-2">{t('sleepPage.emptyBody')}</p>
          <Button variant="primary" size="lg" className="mt-6" onClick={recordNight}>
            <Plus size={18} />
            {t('sleepPage.emptyAction')}
          </Button>
        </div>
      ) : (
        <>
          {/* One filter row above everything it scopes: tiles, charts and the list. */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div role="group" aria-label={t('sleepPage.rangeLabel')} className="flex rounded-xl border border-line bg-surface-2 p-1">
              {SLEEP_RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={range === r}
                  onClick={() => setRange(r)}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                    range === r ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {t(RANGE_LABEL[String(r)]!)}
                </button>
              ))}
            </div>
            <p className="text-[13px] text-ink-3">{t('sleepPage.nightsLogged', { n: inRange.length })}</p>
          </div>

          {inRange.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
              <p className="text-sm text-ink-2">{t('sleepPage.emptyRange')}</p>
              <Button size="sm" className="mt-4" onClick={() => setRange('all')}>
                {t('sleepPage.showAll')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {inRange.length >= 2 ? (
                <>
                  <DurationChart records={inRange} {...axis} />
                  <TimelineChart records={inRange} {...axis} />
                </>
              ) : null}
              <SleepStats records={inRange} goal={goal} />
              {inRange.length >= 2 ? (
                <>
                  <DebtChart records={inRange} {...axis} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <WeekdayChart records={inRange} goal={goal} />
                    <HistogramChart records={inRange} goal={goal} />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ScatterChart records={inRange} className={showMonthly ? undefined : 'sm:col-span-2'} />
                    {showMonthly ? <MonthlyChart records={inRange} goal={goal} /> : null}
                  </div>
                </>
              ) : (
                <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">
                  {t('sleepPage.oneNight')}
                </p>
              )}
              <NightList records={inRange} />
            </div>
          )}
        </>
      )}
    </>
  );
}
