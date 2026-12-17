import { MOOD_LEVELS, type MoodLevel } from '../../../domain/journal';
import type { MoodSplit, TagStat } from '../../../domain/moodStats';
import { useI18n } from '../../../i18n';
import { ChartCard } from '../../charts/ChartCard';
import { MOOD_COLORS, MoodFace } from '../../journal/MoodFace';
import { moodLabel } from '../../journal/MoodPicker';
import { tagLabel } from '../../journal/TagPicker';

const one = (n: number) => n.toFixed(1);
const nearestMood = (avg: number) => Math.min(5, Math.max(1, Math.round(avg))) as MoodLevel;

/** Horizontal bar from a zero baseline: 4px rounded data end, thin. */
function Bar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <span className="block h-2.5 min-w-0 flex-1 rounded-r-[4px] bg-transparent">
      {ratio > 0 ? <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(2, ratio * 100)}%`, background: color }} /> : null}
    </span>
  );
}

/** How many days had each mood, great at the top. */
export function MoodDistribution({ counts }: { counts: readonly number[] }) {
  const { t, fmt } = useI18n();
  const total = counts.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...counts);
  const levels = [...MOOD_LEVELS].reverse();
  return (
    <ChartCard
      title={t('moodStats.distTitle')}
      subtitle={t('moodStats.distSub', { n: total })}
      table={() => ({
        columns: [t('moodStats.mood'), t('moodStats.days'), t('moodStats.share')],
        rows: levels.map((l) => [t(moodLabel(l)), String(counts[l - 1] ?? 0), fmt.percent(total ? (counts[l - 1] ?? 0) / total : 0)]),
      })}
    >
      {() => (
        <ul className="flex flex-col gap-2">
          {levels.map((level) => {
            const n = counts[level - 1] ?? 0;
            return (
              <li key={level} className="flex items-center gap-2.5">
                <MoodFace level={level} scale={2} />
                <span className="w-10 shrink-0 text-[13px] text-ink-2">{t(moodLabel(level))}</span>
                <Bar ratio={n / max} color={MOOD_COLORS[level]} />
                <span className="w-20 shrink-0 text-right text-[12px] tabular-nums text-ink-2">
                  {t('moodStats.daysShare', { n, share: fmt.percent(total ? n / total : 0) })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </ChartCard>
  );
}

/** The feelings that came up most, with the average mood on those days. */
export function TagBreakdown({ stats }: { stats: readonly TagStat[] }) {
  const { t } = useI18n();
  const top = stats.slice(0, 8);
  const max = Math.max(1, ...top.map((s) => s.count));
  return (
    <ChartCard
      title={t('moodStats.tagsTitle')}
      subtitle={t('moodStats.tagsSub')}
      table={() => ({
        columns: [t('moodStats.tags'), t('moodStats.days'), t('moodStats.avgMood')],
        rows: stats.map((s) => [t(tagLabel(s.tag)), String(s.count), s.average === null ? '—' : one(s.average)]),
      })}
    >
      {() =>
        top.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-ink-3">{t('moodStats.tagsEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {top.map((s) => (
              <li key={s.tag} className="flex items-center gap-2.5">
                <span className="w-16 shrink-0 truncate text-[13px] text-ink-2">{t(tagLabel(s.tag))}</span>
                <Bar ratio={s.count / max} color="var(--chart-series)" />
                <span className="w-12 shrink-0 text-right text-[12px] tabular-nums text-ink-2">{t('moodStats.daysN', { n: s.count })}</span>
                <span className="flex w-14 shrink-0 items-center justify-end gap-1 text-[12px] tabular-nums text-ink-3" title={t('moodStats.avgMood')}>
                  {s.average === null ? '—' : (
                    <>
                      <MoodFace level={nearestMood(s.average)} scale={1.5} />
                      {one(s.average)}
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )
      }
    </ChartCard>
  );
}

export interface SplitRow {
  key: string;
  label: string;
  split: MoodSplit;
}

/** Average mood on "yes" vs "no" days, as dumbbells on the 1–5 scale. */
export function MoodSplits({ rows }: { rows: readonly SplitRow[] }) {
  const { t } = useI18n();
  const pos = (avg: number) => `${((avg - 1) / 4) * 100}%`;
  return (
    <ChartCard
      title={t('moodStats.splitTitle')}
      subtitle={t('moodStats.splitSub')}
      table={() => ({
        columns: [t('moodStats.splitItem'), t('moodStats.splitYes'), t('moodStats.splitNo'), t('moodStats.splitDiff')],
        rows: rows.map((r) => [
          r.label,
          `${one(r.split.yes.average)} (${t('moodStats.daysN', { n: r.split.yes.days })})`,
          `${one(r.split.no.average)} (${t('moodStats.daysN', { n: r.split.no.days })})`,
          signed(r.split.difference),
        ]),
      })}
      meta={
        rows.length > 0 ? (
          <div className="mt-2 flex items-center gap-4 text-[12px] text-ink-3">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full bg-[var(--chart-series)]" />
              {t('moodStats.splitYes')}
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-full border-2 border-ink-3" />
              {t('moodStats.splitNo')}
            </span>
          </div>
        ) : null
      }
    >
      {() =>
        rows.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-ink-3">{t('moodStats.splitEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-3.5">
            {rows.map((r) => {
              const lo = Math.min(r.split.yes.average, r.split.no.average);
              const hi = Math.max(r.split.yes.average, r.split.no.average);
              return (
                <li key={r.key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px] text-ink">{r.label}</span>
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-2">
                      {one(r.split.yes.average)} / {one(r.split.no.average)} · <span className="font-medium text-ink">{signed(r.split.difference)}</span>
                    </span>
                  </div>
                  <div className="relative mx-1.5 mt-2 h-3" aria-hidden>
                    <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
                    <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-line-strong" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
                    <span
                      className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-3 bg-surface"
                      style={{ left: pos(r.split.no.average) }}
                    />
                    <span
                      className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--chart-series)] ring-2 ring-surface"
                      style={{ left: pos(r.split.yes.average) }}
                    />
                  </div>
                </li>
              );
            })}
            <li aria-hidden className="mx-1.5 flex justify-between text-[11px] text-ink-3">
              <span>{t(moodLabel(1))}</span>
              <span>{t(moodLabel(3))}</span>
              <span>{t(moodLabel(5))}</span>
            </li>
          </ul>
        )
      }
    </ChartCard>
  );
}

function signed(n: number) {
  const v = Math.round(n * 10) / 10;
  return v > 0 ? `+${v.toFixed(1)}` : v < 0 ? `−${(-v).toFixed(1)}` : '0.0';
}
