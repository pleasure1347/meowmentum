import { habitColorVar } from '../../domain/habitColors';
import { monthlyRates, rateValue, weekdayRates, type Rate } from '../../domain/stats';
import type { Habit } from '../../domain/types';
import { useI18n, type Translate } from '../../i18n';
import { addDays, parts, type DateStr } from '../../lib/dates';
import { BarChart, type BarDomain } from '../charts/BarChart';
import type { Tip } from '../charts/Chart';
import { spreadIndexes } from '../charts/scale';

/** Any Monday: weekday names come from the locale's own formatter. */
const A_MONDAY = '2024-01-01';

/** Rates always run 0–100%, so habits and months compare on one scale. */
const RATE_DOMAIN: BarDomain = { max: 1, step: 0.5, values: [0, 0.5, 1] };

interface RateChartProps {
  habit: Habit;
  done: ReadonlySet<DateStr>;
  today: DateStr;
  className?: string;
}

function useRateText() {
  const { t, fmt } = useI18n();
  const percent = (rate: Rate) => {
    const value = rateValue(rate);
    return value === null ? '—' : fmt.percent(value);
  };
  const tip = (title: string, rate: Rate): Tip =>
    rate.counted === 0
      ? { title, rows: [{ value: '—', label: t('habitChart.noDays') }] }
      : { title, rows: [{ key: 'series', value: percent(rate), label: daysText(t, rate) }] };
  return { t, fmt, percent, tip };
}

const daysText = (t: Translate, rate: Rate) => t('rates.days', { done: rate.done, counted: rate.counted });

/** Weekday analysis (星期分析, SPEC §9): completion on each day of the week, Monday first. */
export function WeekdayRateChart({ habit, done, today, className }: RateChartProps) {
  const { t, fmt, percent, tip } = useRateText();
  const rates = weekdayRates(habit, done, today);
  const names = rates.map((_, i) => fmt.weekdayShort(addDays(A_MONDAY, i)));
  // Under narrow bars 周一 / Mon would collide: the axis says 一 / M, the tip and table keep the full name.
  const narrow = rates.map((_, i) => fmt.weekdayNarrow(addDays(A_MONDAY, i)));
  return (
    <BarChart
      className={className}
      title={t('habitChart.weekdayTitle')}
      subtitle={t('habitChart.weekdaySub')}
      bars={rates.map((r, i) => ({ key: String(i), value: rateValue(r) }))}
      table={() => ({
        columns: [t('habitChart.weekday'), t('habitChart.rate'), t('habitChart.daysDone')],
        rows: rates.map((r, i) => [names[i]!, percent(r), daysText(t, r)]),
      })}
      domain={() => RATE_DOMAIN}
      yTick={(v) => (v === 0 ? '0' : fmt.percent(v))}
      xTicks={(plot, slot) => (slot < 30 ? narrow : names).map((name, i) => ({ pos: plot.left + (i + 0.5) * slot, label: name }))}
      tip={(i) => tip(names[i]!, rates[i]!)}
      color={habitColorVar(habit.color)}
      height={130}
    />
  );
}

/** Monthly trend (每月趋势, SPEC §9): completion in each of the last 12 months. */
export function MonthlyRateChart({ habit, done, today, className }: RateChartProps) {
  const { t, fmt, percent, tip } = useRateText();
  const months = monthlyRates(habit, done, today, 12);
  // January shows its year instead, so the turn of the year stays readable.
  const tickLabel = (month: DateStr) => (parts(month).month === 1 ? String(parts(month).year) : fmt.monthShort(month));
  return (
    <BarChart
      className={className}
      title={t('habitChart.monthlyTitle')}
      subtitle={t('habitChart.monthlySub')}
      bars={months.map((m) => ({ key: m.month, value: rateValue(m) }))}
      table={() => ({
        columns: [t('habitChart.month'), t('habitChart.rate'), t('habitChart.daysDone')],
        rows: months.map((m) => [fmt.monthTitle(m.month), percent(m), daysText(t, m)]),
      })}
      domain={() => RATE_DOMAIN}
      yTick={(v) => (v === 0 ? '0' : fmt.percent(v))}
      xTicks={(plot, slot) =>
        spreadIndexes(months.length, Math.max(2, Math.min(12, Math.floor(plot.width / 40)))).map((i) => ({
          pos: plot.left + (i + 0.5) * slot,
          label: tickLabel(months[i]!.month),
        }))
      }
      tip={(i) => tip(fmt.monthTitle(months[i]!.month), months[i]!)}
      color={habitColorVar(habit.color)}
      height={130}
    />
  );
}
