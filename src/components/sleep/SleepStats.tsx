import { offsetToTime, REGULAR_WINDOW, summarizeSleep, type SleepGoal, type SleepRecord } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import { StatTile } from '../habit/StatTile';
import { formatHours } from './format';

/** SPEC §5 item 3: bedtime regularity first, then the averages, as stat tiles. */
export function SleepStats({ records, goal }: { records: readonly SleepRecord[]; goal: SleepGoal }) {
  const { t, fmt } = useI18n();
  const s = summarizeSleep(records, goal);
  const pct = (v: number | null) => (v === null ? '—' : fmt.percent(v));
  return (
    <section aria-label={t('sleepPage.statsLabel')} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <StatTile
        label={t('sleepPage.statRegularity')}
        value={pct(s.regularity)}
        hint={t('sleepPage.statRegularityHint', { goal: goal.bedtime, min: REGULAR_WINDOW })}
      />
      <StatTile label={t('sleepPage.statEarly')} value={pct(s.earlyRate)} hint={t('sleepPage.statEarlyHint', { goal: goal.bedtime })} />
      <StatTile
        label={t('sleepPage.statDuration')}
        value={s.avgMinutes === null ? '—' : formatHours(s.avgMinutes)}
        unit={t('sleepPage.hoursUnit')}
        hint={t('sleepPage.statDurationHint', { hours: formatHours(goal.minutes) })}
      />
      <StatTile label={t('sleepPage.statBedtime')} value={s.avgBedOffset === null ? '—' : offsetToTime(s.avgBedOffset)} />
      <StatTile label={t('sleepPage.statWake')} value={s.avgWakeOffset === null ? '—' : offsetToTime(s.avgWakeOffset)} />
      <StatTile label={t('sleepPage.statQuality')} value={s.avgQuality === null ? '—' : s.avgQuality.toFixed(1)} unit="/ 5" />
    </section>
  );
}
