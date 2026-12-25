import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react';
import { PageHelp } from '../components/guide/PageHelp';
import { BlockFormModal, type BlockForm } from '../components/planner/BlockFormModal';
import { DayTimeline } from '../components/planner/DayTimeline';
import { IdeaList } from '../components/planner/IdeaList';
import { useReportError } from '../components/habit/useReportError';
import { useNowMinutes, usePlanActions } from '../components/planner/usePlanner';
import { Button, IconButton } from '../components/ui/Button';
import { useToast } from '../components/ui/Toast';
import { useDb, usePlanClasses, usePlanIdeas, usePlanTasks } from '../db/DbContext';
import { scheduleIdea } from '../db/plannerRepo';
import { blocksFor, canAddTask, DEFAULT_BLOCK, dropStart, endTime, isTask, MAX_OPEN_TASKS, suggestStart, tasksOn, weekCount, type PlanClass, type PlanIdea } from '../domain/planner';
import { fromMinutes, toMinutes } from '../domain/sleep';
import { useI18n } from '../i18n';
import { addDays, type DateStr } from '../lib/dates';
import { MASK, usePrivateMode } from '../lib/privacy';
import { useToday } from '../lib/today';

/** A Monday, for weekday names. */
const A_MONDAY = '2026-12-21';

/** The planner (SPEC §5c): one day as a timeline, plus the week's fixed blocks. */
export function PlanPage() {
  const tasks = usePlanTasks();
  const classes = usePlanClasses();
  const ideas = usePlanIdeas();
  const db = useDb();
  const report = useReportError();
  const today = useToday();
  const now = useNowMinutes();
  const actions = usePlanActions();
  const toast = useToast();
  const { t, fmt } = useI18n();
  const [date, setDate] = useState<DateStr>(today);
  const [form, setForm] = useState<BlockForm | null>(null);

  const blocks = useMemo(() => blocksFor(date, tasks ?? [], classes ?? []), [date, tasks, classes]);
  if (tasks === undefined || classes === undefined) return null;

  const isToday = date === today;
  const past = date < today;
  const dayTasks = tasksOn(tasks, date).filter(isTask);
  const week = weekCount(tasks, today);
  const lateOpen = isToday && dayTasks.some((x) => x.doneAt === null && toMinutes(x.start) + x.minutes <= now);

  const addAt = (start: string) => {
    if (past) return toast({ message: t('error.plan-date'), tone: 'error' });
    // Three things already: the form opens on a block (a meal, a rest), which takes no slot.
    setForm({ kind: 'task', date, start, planKind: canAddTask(tasks, date) ? 'task' : 'block' });
  };

  /** Tap a list item: the form, prefilled, at the next free time. */
  const scheduleAt = (idea: PlanIdea) => {
    if (past) return toast({ message: t('error.plan-date'), tone: 'error' });
    setForm({ kind: 'task', date, start: suggestStart(blocks, date, today, now), planKind: 'task', idea });
  };

  /** Drop a list item on the timeline: a half-hour task right there. */
  const dropIdea = (id: string, minute: number) => {
    const idea = ideas?.find((x) => x.id === id);
    if (!idea) return;
    if (past) return toast({ message: t('error.plan-date'), tone: 'error' });
    scheduleIdea(db, id, { date, title: idea.title, start: dropStart(minute), minutes: DEFAULT_BLOCK }, today).catch(report);
  };

  const dayName = isToday ? t('plan.today') : date === addDays(today, 1) ? t('plan.tomorrow') : date === addDays(today, -1) ? t('plan.yesterday') : fmt.weekdayShort(date);

  return (
    <>
      <header className="mb-5">
        <Link to="/" className="mb-2 inline-flex items-center gap-1 text-[13px] text-ink-2 transition hover:text-ink">
          <ChevronLeft size={14} />
          {t('nav.today')}
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="pixel pixel-36 text-ink">{t('plan.pageTitle')}</h1>
          <PageHelp page="plan" />
        </div>
        <p className="mt-1 text-[13px] text-ink-2">{t('plan.weekCount', { done: week.done, total: week.planned })}</p>
      </header>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl border border-line bg-surface">
          <IconButton label={t('plan.prevDay')} onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft size={16} />
          </IconButton>
          <span className="min-w-28 px-1 text-center text-sm font-medium text-ink" aria-live="polite">
            {dayName} · {fmt.numericDate(date)}
          </span>
          <IconButton label={t('plan.nextDay')} onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight size={16} />
          </IconButton>
        </div>
        {!isToday ? (
          <Button size="sm" variant="ghost" onClick={() => setDate(today)}>
            {t('plan.backToToday')}
          </Button>
        ) : null}
        <span className="text-[12px] text-ink-3">{t('plan.dayCount', { n: dayTasks.filter((x) => x.doneAt === null).length, max: MAX_OPEN_TASKS })}</span>
        <span className="ml-auto flex gap-2">
          {lateOpen ? (
            <Button size="sm" onClick={actions.replan}>
              <RotateCcw size={14} />
              {t('plan.replan')}
            </Button>
          ) : null}
          <Button size="sm" variant="primary" disabled={past} onClick={() => addAt(suggestStart(blocks, date, today, now))}>
            <Plus size={14} />
            {t('plan.add')}
          </Button>
        </span>
      </div>

      {!past ? <IdeaList ideas={ideas ?? []} onSchedule={scheduleAt} /> : null}

      <DayTimeline
        date={date}
        today={today}
        now={now}
        tasks={tasks}
        classes={classes}
        onEditTask={(task) => setForm({ kind: 'task', task, date: task.date, start: task.start })}
        onEditClass={(block) => setForm({ kind: 'class', block })}
        onAddAt={(minute) => addAt(fromMinutes(minute))}
        onDropIdea={past ? undefined : dropIdea}
      />
      <p className="mt-2 text-[12px] leading-relaxed text-ink-3">{t('plan.timelineHint')}</p>

      <Classes classes={classes} onEdit={(block) => setForm({ kind: 'class', block })} onAdd={() => setForm({ kind: 'class' })} />

      {form ? <BlockFormModal form={form} onClose={() => setForm(null)} /> : null}
    </>
  );
}

function Classes({ classes, onEdit, onAdd }: { classes: PlanClass[]; onEdit: (c: PlanClass) => void; onAdd: () => void }) {
  const { t, fmt } = useI18n();
  const privateMode = usePrivateMode();
  const sorted = [...classes].sort((a, b) => (a.weekdays[0] ?? 0) - (b.weekdays[0] ?? 0) || a.start.localeCompare(b.start));
  return (
    <section aria-labelledby="plan-classes" className="mt-6">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <h2 id="plan-classes" className="text-sm font-semibold text-ink">
            {t('plan.classesTitle')}
          </h2>
          <p className="text-[12px] text-ink-3">{t('plan.classesSub')}</p>
        </div>
        <Button size="sm" onClick={onAdd}>
          <Plus size={14} />
          {t('plan.addClass')}
        </Button>
      </div>
      {sorted.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-3.5 py-3 text-[13px] text-ink-2">{t('plan.classesEmpty')}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {sorted.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onEdit(c)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-surface-2">
                <span className="plan-class h-8 w-1.5 shrink-0 rounded-full border border-dashed border-line-strong" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{privateMode ? MASK : c.title}</span>
                  <span className="block text-[12px] tabular-nums text-ink-3">
                    {c.weekdays.map((d) => fmt.weekdayShort(addDays(A_MONDAY, d))).join(' ')} · {c.start}–{endTime(c.start, c.minutes)}
                  </span>
                </span>
                <ChevronRight size={14} className="text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
