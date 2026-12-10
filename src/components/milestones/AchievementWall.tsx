import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { checkInStreak } from '../../domain/checkin';
import { habitColorVar } from '../../domain/habitColors';
import { FOCUS_HOUR_TARGETS, milestoneFish, STREAK_TARGETS, trackProgress, type Milestone, type TrackProgress } from '../../domain/milestones';
import { currentStreak } from '../../domain/streak';
import type { Habit } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { CHECKIN_RIBBON, FOCUS_RIBBON, habitRibbon, Medal, type Ribbon } from './Medal';
import { HabitName } from '../habit/HabitName';

/** Hours with at most one decimal; a gap still to go rounds up, so it never reads 0 before it's done. */
const hoursText = (hours: number, up = false) => String((up ? Math.ceil(hours * 10) : Math.round(hours * 10)) / 10);

const NO_DAYS: ReadonlySet<DateStr> = new Set();

interface AchievementWallProps {
  milestones: readonly Milestone[];
  /** Every habit that still exists, archived ones included, in list order. */
  habits: readonly Habit[];
  doneByHabit: ReadonlyMap<string, ReadonlySet<DateStr>>;
  checkInDays: ReadonlySet<DateStr>;
  /** Total hours of finished pomodoros. */
  focusHours: number;
  today: DateStr;
}

/**
 * SPEC §9 成就墙 in three parts — 签到 / 习惯 / 专注 — each a row of medals
 * that light up as milestones are reached, with the way to the next one.
 */
export function AchievementWall({ milestones, habits, doneByHabit, checkInDays, focusHours, today }: AchievementWallProps) {
  const { t } = useI18n();
  const titleId = useId();
  const ofKind = (kind: Milestone['kind'], habitId: string | null = null) =>
    milestones.filter((m) => m.kind === kind && m.habitId === habitId);
  const checkInRun = checkInStreak(checkInDays, today);
  // Archived habits keep their medals, below the ones still counting.
  const ordered = [...habits.filter((h) => h.archivedAt === null), ...habits.filter((h) => h.archivedAt !== null)];

  return (
    <section aria-labelledby={titleId}>
      <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h2 id={titleId} className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">
          {t('wall.title')}
        </h2>
        <p className="text-[13px] text-ink-3">{t('wall.count', { n: milestones.length })}</p>
      </div>
      <div className="flex flex-col gap-4">
        <WallCard title={t('wall.checkin')} subtitle={t('wall.checkinSub', { n: checkInRun })}>
          <Track
            targets={STREAK_TARGETS}
            progress={trackProgress(STREAK_TARGETS, ofKind('checkin'), checkInRun)}
            ribbon={CHECKIN_RIBBON}
            unit="day"
            name={(n) => t('milestone.checkin', { n })}
          />
        </WallCard>

        <WallCard title={t('wall.habits')} subtitle={t('wall.habitsSub')}>
          {ordered.length === 0 ? (
            <p className="text-sm text-ink-3">{t('wall.noHabits')}</p>
          ) : (
            <ul className="-my-3 divide-y divide-line">
              {ordered.map((habit) => {
                const archived = habit.archivedAt !== null;
                const run = currentStreak(habit, doneByHabit.get(habit.id) ?? NO_DAYS, today);
                return (
                  <li key={habit.id} className="py-3">
                    <div className="mb-2 flex items-center gap-2">
                      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: habitColorVar(habit.color) }} />
                      <Link
                        to={`/habit/${habit.id}`}
                        className="min-w-0 truncate rounded-md text-[14px] font-medium text-ink decoration-line-strong underline-offset-4 hover:underline"
                      >
                        <HabitName habit={habit} />
                      </Link>
                      <span className="ml-auto shrink-0 text-[12px] text-ink-3">
                        {archived ? t('detail.archivedTag') : t('wall.current', { n: run })}
                      </span>
                    </div>
                    <Track
                      targets={STREAK_TARGETS}
                      progress={trackProgress(STREAK_TARGETS, ofKind('habit', habit.id), run)}
                      ribbon={habitRibbon(habit.color)}
                      unit="day"
                      name={(n) => t('milestone.habit', { name: habit.name, n })}
                      archived={archived}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </WallCard>

        <WallCard title={t('wall.focus')} subtitle={t('wall.focusSub', { hours: hoursText(focusHours) })}>
          <Track
            targets={FOCUS_HOUR_TARGETS}
            progress={trackProgress(FOCUS_HOUR_TARGETS, ofKind('focus'), focusHours)}
            ribbon={FOCUS_RIBBON}
            unit="hour"
            name={(n) => t('milestone.focus', { n })}
          />
        </WallCard>
      </div>
    </section>
  );
}

function WallCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-4">
      <h3 id={id} className="text-[15px] font-semibold text-ink">
        {title}
      </h3>
      <p className="mt-0.5 text-[12px] text-ink-3">{subtitle}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

interface TrackProps {
  targets: readonly number[];
  progress: TrackProgress;
  ribbon: Ribbon;
  unit: 'day' | 'hour';
  /** The milestone's name for a target, for screen readers. */
  name: (target: number) => string;
  /** No longer counting: medals stay, nothing is "next". */
  archived?: boolean;
}

/** One row of medals with the way to the next one underneath. */
function Track({ targets, progress, ribbon, unit, name, archived = false }: TrackProps) {
  const { t, fmt } = useI18n();
  const { reached, next, remaining } = progress;
  const left = remaining === null ? '' : unit === 'day' ? String(remaining) : hoursText(remaining, true);

  const status = (target: number): string => {
    const m = reached.get(target);
    if (m) return t('wall.earned', { date: fmt.long(m.reachedOn), fish: m.fish });
    const fish = milestoneFish(target);
    if (target === next && !archived) return t(unit === 'day' ? 'wall.toGoDays' : 'wall.toGoHours', { n: left, fish });
    return t('wall.locked', { fish });
  };

  return (
    <div className={archived ? 'opacity-60' : undefined}>
      <ol className="flex flex-wrap gap-1">
        {targets.map((target, i) => {
          const earned = reached.has(target);
          const isNext = target === next && !archived;
          return (
            <li key={target} className="group relative flex w-10 flex-col items-center">
              <span
                role="img"
                tabIndex={0}
                aria-label={t('wall.medalLabel', { name: name(target), status: status(target) })}
                className={`grid place-items-center rounded-lg border p-0.5 ${isNext ? 'border-dashed border-line-strong' : 'border-transparent'}`}
              >
                <Medal ribbon={ribbon} earned={earned} scale={3} />
              </span>
              {/* The UI font, not the pixel one: at this size its dotted 0 reads as 8. */}
              <span aria-hidden className={`mt-1 text-[11px] font-semibold tabular-nums ${earned ? 'text-ink' : 'text-ink-3'}`}>
                {target}
              </span>
              {/* Visual twin of the label above: hover, or keyboard focus. */}
              <span
                aria-hidden
                className={`pointer-events-none absolute bottom-full z-10 mb-1 w-max max-w-[220px] rounded-lg border border-line-strong bg-surface-3 px-2 py-1 text-[12px] text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 ${
                  i === 0 ? 'left-0' : i === targets.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'
                }`}
              >
                {status(target)}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[12px] text-ink-3">
        {archived
          ? t('wall.archived')
          : next === null
            ? t('wall.allDone')
            : t(unit === 'day' ? 'wall.nextDays' : 'wall.nextHours', { n: next, left })}
      </p>
    </div>
  );
}
