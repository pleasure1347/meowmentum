import type { CSSProperties } from 'react';
import { habitColorVar } from '../../domain/habitColors';
import type { CompletionSource, Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { ChartCard } from '../charts/ChartCard';
import { HeatLegend, Heatmap, heatTable } from './Heatmap';

interface HeatmapCardProps {
  habit: Habit;
  days: ReadonlyMap<DateStr, CompletionSource>;
  today: DateStr;
}

/** The habit page's heatmap (SPEC §9), with its legend and table view. */
export function HeatmapCard({ habit, days, today }: HeatmapCardProps) {
  const { t, fmt } = useI18n();
  return (
    <ChartCard
      title={t('heat.title')}
      subtitle={t('heat.sub')}
      table={() => heatTable(habit, days, today, t, fmt)}
      style={{ '--hc': habitColorVar(habit.color) } as CSSProperties}
    >
      {(width, label) => (
        <>
          <Heatmap habit={habit} days={days} today={today} width={width} label={label} />
          <HeatLegend className="mt-3" />
        </>
      )}
    </ChartCard>
  );
}
