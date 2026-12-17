import { MOOD_LEVELS, type JournalEntry, type MoodLevel } from '../../../domain/journal';
import { useI18n } from '../../../i18n';
import { diffDays, type DateStr } from '../../../lib/dates';
import { Chart, makePlot } from '../../charts/Chart';
import { ChartCard } from '../../charts/ChartCard';
import { linear } from '../../charts/scale';
import { MOOD_COLORS } from '../../journal/MoodFace';
import { moodLabel } from '../../journal/MoodPicker';
import { tagLabel } from '../../journal/TagPicker';
import { linePath, nightAxis, nightTicks } from '../../sleep/charts/axes';

type Point = Pick<JournalEntry, 'date' | 'tags'> & { mood: MoodLevel };

/** Back-to-back days only: the line never bridges a day without a mood. */
function runs(points: readonly Point[]): Point[][] {
  const out: Point[][] = [];
  for (const p of points) {
    const run = out[out.length - 1];
    const prev = run?.[run.length - 1];
    if (run && prev && diffDays(p.date, prev.date) === 1) run.push(p);
    else out.push([p]);
  }
  return out;
}

interface Props {
  entries: readonly Pick<JournalEntry, 'date' | 'mood' | 'tags'>[];
  first: DateStr;
  last: DateStr;
}

/** Mood day by day on its own 1–5 scale: a dot per recorded day, colored by the mood it marks. */
export function MoodTrendChart({ entries, first, last }: Props) {
  const { t, fmt } = useI18n();
  const points = entries.filter((e): e is Point => e.mood !== null);

  return (
    <ChartCard
      title={t('moodStats.trendTitle')}
      subtitle={t('moodStats.trendSub')}
      table={() => ({
        columns: [t('moodStats.date'), t('moodStats.mood'), t('moodStats.tags')],
        rows: points.map((p) => [fmt.monthDay(p.date), t(moodLabel(p.mood)), p.tags.map((tag) => t(tagLabel(tag))).join('、') || '—']),
      })}
    >
      {(width, label) => {
        const plot = makePlot(width, 150);
        const { days, x } = nightAxis(first, last, plot);
        const y = linear(0.5, 5.5, plot.bottom, plot.top);
        const xy = points.map((p) => ({ x: x(p.date), y: y(p.mood) }));
        return (
          <Chart
            plot={plot}
            label={label}
            count={points.length}
            xOf={(i) => xy[i]!.x}
            anchorOf={(i) => xy[i]!}
            crosshair
            seriesColor="var(--chart-series)"
            tip={(i) => {
              const p = points[i]!;
              return {
                title: fmt.weekdayLong(p.date),
                rows: [
                  { value: t(moodLabel(p.mood)), key: 'series' },
                  ...(p.tags.length > 0 ? [{ label: t('moodStats.tags'), value: p.tags.map((tag) => t(tagLabel(tag))).join('、') }] : []),
                ],
              };
            }}
            yTicks={MOOD_LEVELS.map((level) => ({ pos: y(level), label: t(moodLabel(level)) }))}
            xTicks={nightTicks(first, days, x, plot, fmt.numericDate)}
          >
            {(active) => (
              <>
                {runs(points).map((run) =>
                  run.length > 1 ? (
                    <path
                      key={run[0]!.date}
                      d={linePath(run.map((p) => ({ x: x(p.date), y: y(p.mood) })))}
                      fill="none"
                      stroke="var(--chart-series)"
                      strokeOpacity={0.45}
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                  ) : null,
                )}
                {points.map((p, i) => (
                  <circle
                    key={p.date}
                    cx={xy[i]!.x}
                    cy={xy[i]!.y}
                    r={i === active ? 6 : 4}
                    fill={MOOD_COLORS[p.mood]}
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ))}
              </>
            )}
          </Chart>
        );
      }}
    </ChartCard>
  );
}
