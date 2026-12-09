import type { FocusDay, FocusWeek } from '../../../domain/focus';
import { useI18n } from '../../../i18n';
import { minutesText } from '../format';
import type { Plot } from '../../charts/Chart';
import { spreadIndexes } from '../../charts/scale';
import { FocusBarChart } from './FocusBarChart';

/** A few labels spread along the bars, both ends included, about 72px apart. */
function spreadTicks(count: number, plot: Plot, slot: number, label: (i: number) => string) {
  const n = Math.max(2, Math.min(7, Math.floor(plot.width / 72)));
  return spreadIndexes(count, n).map((i) => ({ pos: plot.left + (i + 0.5) * slot, label: label(i) }));
}

/** SPEC §6: focus minutes per day over the range, empty days included. */
export function DailyFocusChart({ days }: { days: readonly FocusDay[] }) {
  const { t, fmt } = useI18n();
  const minutes = (m: number) => minutesText(t, m);
  return (
    <FocusBarChart
      title={t('focusChart.dailyTitle')}
      subtitle={t('focusChart.dailySub')}
      bars={days.map((d) => ({ key: d.date, minutes: d.minutes }))}
      table={() => ({
        columns: [t('focusChart.date'), t('focusChart.minutes'), t('focusChart.count')],
        rows: days.filter((d) => d.count > 0).map((d) => [fmt.monthDay(d.date), minutes(d.minutes), String(d.count)]),
      })}
      xTicks={(plot, slot) => spreadTicks(days.length, plot, slot, (i) => fmt.numericDate(days[i]!.date))}
      tipTitle={(i) => fmt.weekdayLong(days[i]!.date)}
      tipLabel={(i) => t('focusChart.countValue', { n: days[i]!.count })}
      height={150}
    />
  );
}

/** SPEC §6: focus minutes per week (Monday first). */
export function WeeklyFocusChart({ weeks, className }: { weeks: readonly FocusWeek[]; className?: string }) {
  const { t, fmt } = useI18n();
  const minutes = (m: number) => minutesText(t, m);
  return (
    <FocusBarChart
      className={className}
      title={t('focusChart.weeklyTitle')}
      subtitle={t('focusChart.weeklySub')}
      bars={weeks.map((w) => ({ key: w.week, minutes: w.minutes }))}
      table={() => ({
        columns: [t('focusChart.week'), t('focusChart.minutes'), t('focusChart.count')],
        rows: weeks.map((w) => [fmt.monthDay(w.week), minutes(w.minutes), String(w.count)]),
      })}
      xTicks={(plot, slot) => spreadTicks(weeks.length, plot, slot, (i) => fmt.numericDate(weeks[i]!.week))}
      tipTitle={(i) => t('focusChart.weekOf', { date: fmt.monthDay(weeks[i]!.week) })}
      tipLabel={(i) => t('focusChart.countValue', { n: weeks[i]!.count })}
    />
  );
}

const hourText = (h: number) => `${h}:00`;

/** SPEC §6 "最常专注的时间段": focus minutes in each hour of the day. */
export function HourFocusChart({ hours, className }: { hours: readonly number[]; className?: string }) {
  const { t } = useI18n();
  const span = (h: number) => `${hourText(h)}–${hourText(h + 1)}`;
  return (
    <FocusBarChart
      className={className}
      title={t('focusChart.hourTitle')}
      subtitle={t('focusChart.hourSub')}
      bars={hours.map((minutes, h) => ({ key: String(h), minutes }))}
      table={() => ({
        columns: [t('focusChart.hour'), t('focusChart.minutes')],
        rows: hours.flatMap((m, h) => (m > 0 ? [[span(h), minutesText(t, m)]] : [])),
      })}
      // Hours label their boundaries: 0:00 at the left edge, 24:00 at the right.
      xTicks={(plot, slot) => [0, 6, 12, 18, 24].map((h) => ({ pos: plot.left + h * slot, label: hourText(h) }))}
      tipTitle={span}
      tipLabel={() => t('focusChart.focused')}
    />
  );
}
