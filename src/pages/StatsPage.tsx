import { PageHelp } from '../components/guide/PageHelp';
import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { StatTile } from '../components/habit/StatTile';
import { Clover } from '../components/pixel/Clover';
import { HabitStatsCard } from '../components/stats/HabitStatsCard';
import { MoodStatsSection } from '../components/stats/mood/MoodStatsSection';
import { PlanStatsSection } from '../components/stats/plan/PlanStatsSection';
import { HeatLegend } from '../components/stats/Heatmap';
import { daysFor, useCheckIns, useCompletions, useDoneIndex, useHabits } from '../db/DbContext';
import { rateValue, statsOverview } from '../domain/stats';
import { useI18n } from '../i18n';
import type { DateStr } from '../lib/dates';
import { useToday } from '../lib/today';
import { useHabitLabel } from '../lib/privacy';

/** SPEC §9: the headline numbers, then every active habit with its streaks, recent rates and a year of heatmap. */
export function StatsPage() {
  const habits = useHabits();
  const completions = useCompletions();
  const checkIns = useCheckIns();
  const index = useDoneIndex(completions);
  const today = useToday();
  const { t, fmt } = useI18n();
  const habitLabel = useHabitLabel();

  const doneByHabit = useMemo(() => {
    const map = new Map<string, Set<DateStr>>();
    for (const [habitId, days] of index) map.set(habitId, new Set(days.keys()));
    return map;
  }, [index]);
  const checkInDays = useMemo(() => new Set((checkIns ?? []).map((c) => c.date)), [checkIns]);

  if (habits === undefined || completions === undefined || checkIns === undefined) return null;

  const active = habits.filter((h) => h.archivedAt === null);
  const archived = habits.length - active.length;
  const overview = statsOverview(habits, doneByHabit, checkInDays, today);
  const recent = rateValue(overview.recent);
  const top = overview.topStreak ? habits.find((h) => h.id === overview.topStreak!.habitId) : undefined;
  const dayUnit = t('pinned.unit');

  return (
    <>
      <header className="mb-6">
        <div className="flex items-center gap-2">
          <h1 className="pixel pixel-36 text-ink">{t('nav.stats')}</h1>
          <PageHelp page="stats" />
        </div>
      </header>

      {active.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
          <Clover scale={4} />
          <h2 className="mt-5 text-lg font-semibold text-ink">{t('stats.emptyTitle')}</h2>
          <p className="mt-1.5 max-w-xs text-sm text-ink-2">{t('stats.emptyBody')}</p>
          <Link
            to="/"
            className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-medium text-on-accent transition hover:brightness-110"
          >
            <Plus size={18} />
            {t('stats.emptyAction')}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <section aria-label={t('stats.overview')} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile
              label={t('stats.recentRate')}
              value={recent === null ? '—' : fmt.percent(recent)}
              hint={t('stats.recentRateHint', { done: overview.recent.done, counted: overview.recent.counted })}
            />
            <StatTile
              label={t('stats.total')}
              value={overview.total}
              unit={t('detail.timesUnit')}
              hint={t('stats.totalHint', { n: overview.recent.done })}
            />
            <StatTile
              label={t('stats.topStreak')}
              value={overview.topStreak?.days ?? 0}
              unit={dayUnit}
              hint={top ? t('stats.topStreakHint', { name: habitLabel(top) }) : undefined}
            />
            <StatTile
              label={t('stats.checkIn')}
              value={overview.checkInStreak}
              unit={dayUnit}
              hint={t('stats.checkInHint', { n: overview.checkInBest })}
            />
          </section>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">{t('stats.habitsLabel')}</p>
            {/* One key for every heatmap below, in the accent; each card draws in its own habit's color. */}
            <div style={{ '--hc': 'var(--accent)' } as CSSProperties}>
              <HeatLegend />
            </div>
          </div>
          {active.map((habit) => (
            <HabitStatsCard key={habit.id} habit={habit} days={daysFor(index, habit.id)} today={today} />
          ))}
          {archived > 0 ? <p className="px-1 text-[12px] text-ink-3">{t('stats.archivedNote', { n: archived })}</p> : null}
        </div>
      )}

      <PlanStatsSection />
      <MoodStatsSection habits={habits} doneByHabit={doneByHabit} />
    </>
  );
}
