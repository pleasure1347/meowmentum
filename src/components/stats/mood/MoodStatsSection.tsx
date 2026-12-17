import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { RangeFilter } from '../../charts/RangeFilter';
import { StatTile } from '../../habit/StatTile';
import { tagLabel } from '../../journal/TagPicker';
import { useFocusSessions, useJournal, useSleepGoal, useSleepRecords } from '../../../db/DbContext';
import { isFinished } from '../../../domain/focus';
import { averageMood, countMoods, entriesInRange, MOOD_RANGES, moodSplit, tagStats, type MoodRange } from '../../../domain/moodStats';
import { sleepMinutes } from '../../../domain/sleep';
import type { Habit } from '../../../domain/types';
import { useI18n } from '../../../i18n';
import { addDays, type DateStr } from '../../../lib/dates';
import { useHabitLabel } from '../../../lib/privacy';
import { useToday } from '../../../lib/today';
import { formatHours } from '../../sleep/format';
import { MoodDistribution, MoodSplits, TagBreakdown, type SplitRow } from './MoodBreakdown';
import { MoodTrendChart } from './MoodTrendChart';

interface Props {
  habits: readonly Habit[];
  doneByHabit: ReadonlyMap<string, ReadonlySet<DateStr>>;
}

/** Stats for mood and feelings (SPEC §5b): trend, spread, feelings, and what goes with better days. */
export function MoodStatsSection({ habits, doneByHabit }: Props) {
  const entries = useJournal();
  const sleeps = useSleepRecords();
  const goal = useSleepGoal();
  const sessions = useFocusSessions();
  const today = useToday();
  const { t } = useI18n();
  const habitLabel = useHabitLabel();
  const [range, setRange] = useState<MoodRange>(30);

  const pomodoroDays = useMemo(() => new Set((sessions ?? []).filter(isFinished).map((s) => s.date)), [sessions]);
  const sleepByNight = useMemo(() => new Map((sleeps ?? []).map((r) => [r.night, sleepMinutes(r.bedtime, r.wake)])), [sleeps]);

  if (entries === undefined || sleeps === undefined || goal === undefined || sessions === undefined) return null;

  const recorded = entries.filter((e) => e.mood !== null || e.tags.length > 0);
  const inRange = entriesInRange(recorded, range, today);
  const first = range === 'all' ? (inRange[0]?.date ?? today) : addDays(today, -(range - 1));
  const average = averageMood(inRange);
  const tags = tagStats(inRange);
  const moodDays = inRange.filter((e) => e.mood !== null).length;

  const splits: SplitRow[] = [];
  const sleepSplit = moodSplit(inRange, (d) => {
    const minutes = sleepByNight.get(addDays(d, -1));
    return minutes === undefined ? null : minutes >= goal.minutes;
  });
  if (sleepSplit) splits.push({ key: 'sleep', label: t('moodStats.splitSleep', { hours: formatHours(goal.minutes) }), split: sleepSplit });
  const focusSplit = moodSplit(inRange, (d) => pomodoroDays.has(d));
  if (focusSplit) splits.push({ key: 'focus', label: t('moodStats.splitFocus'), split: focusSplit });
  for (const habit of habits) {
    if (habit.archivedAt !== null) continue;
    const done = doneByHabit.get(habit.id);
    const split = moodSplit(inRange, (d) => (d < habit.startDate ? null : (done?.has(d) ?? false)));
    if (split) splits.push({ key: habit.id, label: t('moodStats.splitHabit', { name: habitLabel(habit) }), split });
  }
  splits.sort((a, b) => Math.abs(b.split.difference) - Math.abs(a.split.difference));

  return (
    <section aria-labelledby="mood-stats" className="mt-8 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <h2 id="mood-stats" className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">
          {t('moodStats.label')}
        </h2>
        {recorded.length > 0 ? <RangeFilter ranges={MOOD_RANGES} value={range} onChange={setRange} /> : null}
      </div>

      {recorded.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
          <p className="text-sm text-ink-2">{t('moodStats.empty')}</p>
          <Link to="/journal" className="mt-3 inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
            {t('moodStats.emptyAction')}
          </Link>
        </div>
      ) : inRange.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">{t('moodStats.emptyRange')}</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatTile label={t('moodStats.average')} value={average === null ? '—' : average.toFixed(1)} hint={t('moodStats.averageHint')} />
            <StatTile label={t('moodStats.daysLogged')} value={moodDays} unit={t('pinned.unit')} />
            <StatTile label={t('moodStats.topTag')} value={tags[0] ? t(tagLabel(tags[0].tag)) : '—'} hint={tags[0] ? t('moodStats.daysN', { n: tags[0].count }) : undefined} />
          </div>
          {moodDays > 0 ? <MoodTrendChart entries={inRange} first={first} last={today} /> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <MoodDistribution counts={countMoods(inRange)} />
            <TagBreakdown stats={tags} />
          </div>
          <MoodSplits rows={splits.slice(0, 6)} />
        </>
      )}
    </section>
  );
}
