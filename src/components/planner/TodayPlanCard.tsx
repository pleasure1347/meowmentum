import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, ChevronRight, ListTodo, Play, Plus, RotateCcw } from 'lucide-react';
import { usePlanClasses, usePlanIdeas, usePlanTasks } from '../../db/DbContext';
import {
  blocksFor,
  canAddTask,
  endTime,
  EVENING_FROM,
  isTask,
  leftovers,
  MAX_OPEN_TASKS,
  nowState,
  PLAN_FISH,
  suggestStart,
  tasksOn,
  weekCount,
  type Block,
  type PlanIdea,
  type PlanTask,
} from '../../domain/planner';
import { fromMinutes } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import { addDays, type DateStr } from '../../lib/dates';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useToday } from '../../lib/today';
import { Fish } from '../pixel/Fish';
import { Button } from '../ui/Button';
import { BlockFormModal, type BlockForm } from './BlockFormModal';
import { useNowMinutes, usePlanActions } from './usePlanner';

const timeRange = (b: Pick<Block, 'start' | 'end'>) => `${fromMinutes(b.start)}–${b.end >= 1440 ? '24:00' : fromMinutes(b.end)}`;

/**
 * The top of Today (SPEC §5c): the one task to do now, so the day's plan is
 * in front of you the moment the app opens. In the evening it turns to
 * tomorrow: settle today's leftovers, then plan up to three things.
 */
export function TodayPlanCard() {
  const tasks = usePlanTasks();
  const classes = usePlanClasses();
  const ideas = usePlanIdeas();
  const today = useToday();
  const now = useNowMinutes();
  const { t } = useI18n();
  const [form, setForm] = useState<BlockForm | null>(null);
  const tomorrow = addDays(today, 1);

  const blocks = useMemo(() => blocksFor(today, tasks ?? [], classes ?? []), [today, tasks, classes]);
  if (tasks === undefined || classes === undefined) return null;

  const evening = now >= EVENING_FROM;
  const state = nowState(blocks, now);
  // Tasks only: blocks (lunch, rest) are on the strip, not in the counts.
  const todays = tasksOn(tasks, today).filter(isTask);
  const done = todays.filter((x) => x.doneAt !== null).length;
  const week = weekCount(tasks, today);
  const old = leftovers(tasks, today);
  const openToday = todays.filter((x) => x.doneAt === null);

  const add = (date: DateStr) => {
    const dayBlocks = date === today ? blocks : blocksFor(date, tasks, classes);
    setForm({ kind: 'task', date, start: suggestStart(dayBlocks, date, today, now) });
  };

  return (
    <section aria-labelledby="today-plan" className="rounded-2xl border border-line bg-surface px-4 pb-3 pt-3.5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="today-plan" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ListTodo size={16} className="text-accent" />
          {t(evening ? 'plan.eveningTitle' : 'plan.title')}
        </h2>
        <Link to="/plan" className="flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[12px] font-medium text-ink-2 transition hover:bg-surface-2 hover:text-ink">
          {t('plan.timeline')}
          <ChevronRight size={14} />
        </Link>
      </div>

      {!evening && old.length > 0 ? <Leftovers tasks={old} today={today} /> : null}

      {evening ? (
        <Evening
          tomorrow={tomorrow}
          openToday={openToday}
          tomorrows={tasksOn(tasks, tomorrow).filter(isTask).sort((a, b) => a.start.localeCompare(b.start))}
          canAdd={canAddTask(tasks, tomorrow)}
          onAdd={() => add(tomorrow)}
          ideas={ideas ?? []}
          onPickIdea={(idea) => setForm({ kind: 'task', date: tomorrow, start: suggestStart(blocksFor(tomorrow, tasks, classes), tomorrow, today, now), planKind: 'task', idea })}
          onEdit={(task) => setForm({ kind: 'task', task, date: task.date, start: task.start })}
          running={state.kind === 'now' ? state.block : null}
        />
      ) : (
        <Hero
          state={state}
          firstStep={state.kind === 'now' || state.kind === 'next' || state.kind === 'late' ? (todays.find((x) => x.id === state.block.id)?.firstStep ?? '') : ''}
          now={now}
          later={openToday.length - (state.kind === 'now' || state.kind === 'next' || state.kind === 'late' ? 1 : 0)}
          canAdd={canAddTask(tasks, today)}
          onAdd={() => add(today)}
        />
      )}

      {!evening && blocks.length > 0 ? <DayStrip blocks={blocks} now={now} /> : null}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px] text-ink-3">
        <span>
          {t('plan.todayCount', { done, total: todays.length })} · {t('plan.weekCount', { done: week.done, total: week.planned })}
        </span>
        {!evening && canAddTask(tasks, today) && state.kind !== 'empty' ? (
          <Button size="sm" variant="ghost" onClick={() => add(today)}>
            <Plus size={14} />
            {t('plan.add')}
          </Button>
        ) : null}
      </div>

      {form ? <BlockFormModal form={form} onClose={() => setForm(null)} /> : null}
    </section>
  );
}

function Earn() {
  return (
    <span aria-hidden className="flex items-center gap-0.5 text-[12px] font-medium text-ink-2">
      +{PLAN_FISH}
      <Fish scale={1} />
    </span>
  );
}

function Title({ text, className = '' }: { text: string; className?: string }) {
  const privateMode = usePrivateMode();
  return <span className={`min-w-0 break-words ${className}`}>{privateMode ? MASK : text}</span>;
}

function Hero({
  state,
  firstStep,
  now,
  later,
  canAdd,
  onAdd,
}: {
  state: ReturnType<typeof nowState>;
  firstStep: string;
  now: number;
  later: number;
  canAdd: boolean;
  onAdd: () => void;
}) {
  const { t } = useI18n();
  const actions = usePlanActions();
  const reduce = useReducedMotion();

  if (state.kind === 'empty') {
    return (
      <div className="rounded-xl border border-dashed border-line-strong px-3.5 py-3.5">
        <p className="text-[15px] font-medium text-ink">{t('plan.emptyTitle')}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{t('plan.emptyBody', { max: MAX_OPEN_TASKS })}</p>
        <Button variant="primary" size="sm" className="mt-3" onClick={onAdd}>
          <Plus size={14} />
          {t('plan.addFirst')}
        </Button>
      </div>
    );
  }
  if (state.kind === 'all-done') {
    return (
      <div className="rounded-xl bg-accent-soft px-3.5 py-3.5">
        <p className="text-[15px] font-medium text-ink">{t('plan.allDone')}</p>
        <p className="mt-1 text-[13px] text-ink-2">{t(canAdd ? 'plan.allDoneMore' : 'plan.allDoneRest')}</p>
      </div>
    );
  }

  const { block } = state;
  const label =
    state.kind === 'now'
      ? t('plan.nowLabel', { left: block.end - now })
      : state.kind === 'late'
        ? t('plan.lateLabel')
        : t('plan.nextLabel', { in: block.start - now });

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={block.id}
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? undefined : { opacity: 0, y: -6 }}
        transition={{ duration: 0.18 }}
        className={`rounded-xl border px-3.5 py-3 ${state.kind === 'now' ? 'border-accent/60 bg-accent-soft' : state.kind === 'late' ? 'border-line-strong bg-surface-2' : 'border-line bg-surface-2'}`}
        data-testid="plan-hero"
      >
        <p className={`text-[12px] font-semibold uppercase tracking-wide ${state.kind === 'late' ? 'text-danger' : 'text-accent'}`}>{label}</p>
        <p className="mt-1 text-[17px] font-semibold leading-snug text-ink">
          <Title text={block.title} />
        </p>
        <p className="mt-0.5 text-[13px] tabular-nums text-ink-2">
          {timeRange(block)}
          {later > 0 ? <span className="text-ink-3"> · {t('plan.laterCount', { n: later })}</span> : null}
        </p>
        {firstStep ? (
          <p className="mt-2 flex items-baseline gap-1.5 text-[13px] text-ink">
            <span className="shrink-0 font-medium text-accent">{t('plan.stepLabel')}</span>
            <Title text={firstStep} />
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => actions.setDone(block.id, true)}>
            <Check size={14} />
            {t('plan.markDone')}
            <span className="sr-only">{t('plan.earnHint', { fish: PLAN_FISH })}</span>
          </Button>
          {state.kind === 'late' ? (
            <>
              <Button size="sm" onClick={actions.replan}>
                <RotateCcw size={14} />
                {t('plan.replan')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => actions.toTomorrow(block.id)}>
                {t('plan.toTomorrow')}
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={() => actions.startFocus(block.id)}>
              <Play size={14} />
              {t('plan.focus')}
            </Button>
          )}
          <span className="ml-auto">
            <Earn />
          </span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * The whole day at a glance under the card's main line: classes striped,
 * tasks in the accent, a mark at the current time. Taps through to the timeline.
 */
function DayStrip({ blocks, now }: { blocks: Block[]; now: number }) {
  const { t } = useI18n();
  const from = Math.min(7 * 60, Math.floor(Math.min(...blocks.map((b) => b.start), now) / 60) * 60);
  const to = 24 * 60;
  const pct = (m: number) => `${((Math.min(Math.max(m, from), to) - from) / (to - from)) * 100}%`;
  const hours = [from, ...[9, 12, 15, 18, 21].map((h) => h * 60).filter((m) => m > from + 60)];
  return (
    <Link to="/plan" aria-label={t('plan.stripLabel')} className="group mt-3 block" data-testid="day-strip">
      <div className="relative h-5 overflow-hidden rounded-md bg-surface-2 ring-1 ring-line transition group-hover:ring-line-strong">
        {blocks.map((b) => (
          <span
            key={`${b.kind}-${b.id}`}
            className={`absolute inset-y-0.5 rounded-[3px] ${b.kind === 'class' ? 'plan-class ring-1 ring-line-strong' : b.kind === 'block' ? 'bg-surface-3 ring-1 ring-line-strong' : b.done ? 'bg-accent/35' : 'bg-accent'}`}
            style={{ left: pct(b.start), width: `max(3px, calc(${pct(b.end)} - ${pct(b.start)}))` }}
          />
        ))}
        {now >= from ? <span className="absolute inset-y-0 w-0.5 bg-danger" style={{ left: pct(now) }} /> : null}
      </div>
      <div className="relative mt-1 h-3 text-[10px] tabular-nums text-ink-3">
        {hours.map((m) => (
          <span key={m} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: pct(m) }}>
            {m / 60}
          </span>
        ))}
      </div>
    </Link>
  );
}

/** Unfinished tasks from earlier days: nothing piles up by itself; each one asks. */
function Leftovers({ tasks, today }: { tasks: PlanTask[]; today: DateStr }) {
  const { t, fmt } = useI18n();
  const actions = usePlanActions();
  // The most recent three; the rest wait their turn (or go all at once).
  const shown = tasks.slice(-3);
  return (
    <div className="mb-3 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-ink-2">{t('plan.leftoverTitle', { n: tasks.length })}</p>
        {tasks.length > 1 ? (
          <button type="button" onClick={() => actions.dropAll(tasks.map((x) => x.id))} className="text-[12px] text-ink-3 underline-offset-2 transition hover:text-ink hover:underline">
            {t('plan.dropAll')}
          </button>
        ) : null}
      </div>
      <ul className="space-y-1.5">
        {shown.map((task) => (
          <li key={task.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <span className="tabular-nums text-ink-3">{fmt.numericDate(task.date)}</span>
            <Title text={task.title} className="flex-1 text-ink" />
            <span className="flex gap-1">
              <Button size="sm" onClick={() => actions.moveTo(task.id, today)}>
                {t('plan.toToday')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => actions.drop(task.id)}>
                {t('plan.drop')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Evening({
  tomorrow,
  openToday,
  tomorrows,
  canAdd,
  onAdd,
  ideas,
  onPickIdea,
  onEdit,
  running,
}: {
  tomorrow: DateStr;
  openToday: PlanTask[];
  tomorrows: PlanTask[];
  canAdd: boolean;
  onAdd: () => void;
  ideas: PlanIdea[];
  onPickIdea: (idea: PlanIdea) => void;
  onEdit: (task: PlanTask) => void;
  running: Block | null;
}) {
  const { t, fmt } = useI18n();
  const actions = usePlanActions();
  return (
    <div className="space-y-3">
      {running ? (
        <p className="flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-[13px] text-ink">
          <span className="font-semibold text-accent">{t('plan.nowShort')}</span>
          <Title text={running.title} className="flex-1" />
          <Button size="sm" variant="primary" onClick={() => actions.setDone(running.id, true)}>
            <Check size={14} />
            {t('plan.markDone')}
          </Button>
        </p>
      ) : null}

      {openToday.filter((x) => x.id !== running?.id).length > 0 ? (
        <div>
          <p className="mb-1.5 text-[12px] font-medium text-ink-2">{t('plan.reviewTitle')}</p>
          <ul className="space-y-1.5">
            {openToday
              .filter((x) => x.id !== running?.id)
              .map((task) => (
                <li key={task.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                  <span className="tabular-nums text-ink-3">{task.start}</span>
                  <Title text={task.title} className="flex-1 text-ink" />
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" aria-label={t('plan.markDoneNamed', { name: task.title })} onClick={() => actions.setDone(task.id, true)}>
                      <Check size={14} />
                    </Button>
                    <Button size="sm" onClick={() => actions.toTomorrow(task.id)}>
                      {t('plan.toTomorrow')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => actions.drop(task.id)}>
                      {t('plan.drop')}
                    </Button>
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      <div>
        <p className="mb-1.5 text-[12px] font-medium text-ink-2">
          {t('plan.tomorrowTitle')} · {fmt.weekdayShort(tomorrow)}
        </p>
        {tomorrows.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-ink-2">{t('plan.tomorrowEmpty', { max: MAX_OPEN_TASKS })}</p>
        ) : (
          <ul className="space-y-1">
            {tomorrows.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[13px] transition hover:bg-surface-2"
                >
                  <span className="tabular-nums text-ink-3">
                    {task.start}–{endTime(task.start, task.minutes)}
                  </span>
                  <Title text={task.title} className="flex-1 text-ink" />
                  <ArrowRight size={13} className="text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {canAdd ? (
          <Button size="sm" variant={tomorrows.length === 0 ? 'primary' : 'secondary'} className="mt-2" onClick={onAdd}>
            <Plus size={14} />
            {t('plan.planTomorrow')}
          </Button>
        ) : null}
        {canAdd && ideas.length > 0 ? (
          <div className="mt-2.5">
            <p className="mb-1.5 text-[12px] text-ink-3">{t('plan.fromList')}</p>
            <ul className="flex flex-wrap gap-1.5">
              {ideas.slice(0, 5).map((idea) => (
                <li key={idea.id} className="min-w-0 max-w-full">
                  <button
                    type="button"
                    onClick={() => onPickIdea(idea)}
                    className="flex max-w-full items-center gap-1 rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-[13px] text-ink transition hover:border-accent"
                  >
                    <Plus size={12} className="shrink-0 text-ink-3" />
                    <Title text={idea.title} className="truncate" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
