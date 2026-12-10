import { useMemo, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { habitColorVar } from '../../domain/habitColors';
import { rateValue, recentRate } from '../../domain/stats';
import { summarizeHabit } from '../../domain/streak';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { ChartCard } from '../charts/ChartCard';
import { Heatmap, heatTable } from './Heatmap';
import { RECENT_DAYS } from './RateMeters';
import { HabitName } from '../habit/HabitName';

interface HabitStatsCardProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  today: DateStr;
}

/**
 * One habit on the stats page: its streaks and recent rates over a year of
 * heatmap. The name links to the habit's own page for the full breakdown.
 */
export function HabitStatsCard({ habit, days, today }: HabitStatsCardProps) {
  const { t, fmt } = useI18n();
  const done = useMemo(() => new Set(days.keys()), [days]);
  const summary = summarizeHabit(habit, done, today);
  const figures = [
    { key: 'current', label: t('detail.current'), value: t('common.days', { n: summary.current }) },
    { key: 'best', label: t('detail.best'), value: t('common.days', { n: summary.best }) },
    ...RECENT_DAYS.map((n) => {
      const rate = rateValue(recentRate(habit, done, today, n));
      return { key: `r${n}`, label: t('stats.recent', { n }), value: rate === null ? '—' : fmt.percent(rate) };
    }),
  ];

  return (
    <ChartCard
      title={habit.name}
      heading={
        <Link to={`/habit/${habit.id}`} className="group inline-flex max-w-full items-center gap-2 rounded-md">
          <span aria-hidden className="size-3 shrink-0 rounded-[3px] bg-[var(--hc)]" />
          <HabitName habit={habit} className="truncate decoration-line-strong underline-offset-4 group-hover:underline" />
          <ChevronRight aria-hidden size={16} className="-ml-1 shrink-0 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-ink" />
        </Link>
      }
      meta={
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          {figures.map((f) => (
            <div key={f.key}>
              <dt className="text-[12px] text-ink-3">{f.label}</dt>
              <dd className="text-[15px] font-semibold text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      }
      table={() => heatTable(habit, days, today, t, fmt)}
      style={{ '--hc': habitColorVar(habit.color) } as CSSProperties}
    >
      {(width) => <Heatmap habit={habit} days={days} today={today} width={width} label={t('heat.of', { name: habit.name })} />}
    </ChartCard>
  );
}
