import type { FocusSummary } from '../../domain/focus';
import { useI18n } from '../../i18n';
import { StatTile } from '../habit/StatTile';
import { formatHours } from '../sleep/format';

const hourText = (h: number) => `${h}:00`;

/** SPEC §6 stats as tiles: total time, pomodoros, the daily average and the busiest hour. */
export function FocusStats({ summary, days }: { summary: FocusSummary; days: number }) {
  const { t } = useI18n();
  const underHour = summary.minutes < 60;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <StatTile
        label={t('focus.statMinutes')}
        value={underHour ? Math.round(summary.minutes) : formatHours(summary.minutes)}
        unit={t(underHour ? 'focus.minutesUnit' : 'focus.hoursUnit')}
      />
      <StatTile
        label={t('focus.statPomodoros')}
        value={summary.pomodoros}
        hint={summary.abandoned > 0 ? t('focus.statAbandoned', { n: summary.abandoned }) : undefined}
      />
      <StatTile
        label={t('focus.statPerDay')}
        value={Math.round(summary.minutes / Math.max(1, days))}
        unit={t('focus.minutesUnit')}
        hint={t('focus.statActiveDays', { n: summary.activeDays })}
      />
      <StatTile
        label={t('focus.statTopHour')}
        value={summary.topHour === null ? '—' : hourText(summary.topHour)}
        hint={
          summary.topHour === null
            ? undefined
            : t('focus.statTopHourHint', { from: hourText(summary.topHour), to: hourText(summary.topHour + 1) })
        }
      />
    </div>
  );
}
