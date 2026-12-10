import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Archive, ArchiveRestore, ArrowLeft, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { HabitFormModal } from '../components/habit/HabitFormModal';
import { MonthCalendar } from '../components/habit/MonthCalendar';
import { StatTile } from '../components/habit/StatTile';
import { useDayToggle } from '../components/habit/useDayToggle';
import { useReportError } from '../components/habit/useReportError';
import { HeatmapCard } from '../components/stats/HeatmapCard';
import { MonthlyRateChart, WeekdayRateChart } from '../components/stats/RateCharts';
import { RateMeters } from '../components/stats/RateMeters';
import { IconButton } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { daysFor, useCompletions, useDb, useDoneIndex, useHabits } from '../db/DbContext';
import { archiveHabit, deleteHabit, restoreHabit, setPinned } from '../db/habitsRepo';
import { habitColorVar } from '../domain/habitColors';
import { pickPinned } from '../domain/pinned';
import { monthlyRates, rateBetween } from '../domain/stats';
import { summarizeHabit } from '../domain/streak';
import { useI18n } from '../i18n';
import { useToday } from '../lib/today';
import { useHabitLabel } from '../lib/privacy';
import { HabitName } from '../components/habit/HabitName';

/** Counted days before the weekday chart shows: two of every weekday. */
const WEEKDAY_MIN_DAYS = 14;

export function HabitDetailPage() {
  const { id } = useParams();
  const habits = useHabits();
  const completions = useCompletions();
  const index = useDoneIndex(completions);
  const today = useToday();
  const db = useDb();
  const navigate = useNavigate();
  const toast = useToast();
  const reportError = useReportError();
  const { t, fmt } = useI18n();
  const habitLabel = useHabitLabel();
  const { toggleDay, dialog } = useDayToggle();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (habits === undefined || completions === undefined) return null;
  const habit = habits.find((h) => h.id === id);

  if (!habit) {
    return (
      <div className="py-16 text-center">
        <p className="text-ink-2">{t('detail.notFound')}</p>
        <Link to="/" className="mt-4 inline-block font-medium text-accent">
          {t('notFound.back')}
        </Link>
      </div>
    );
  }

  const days = daysFor(index, habit.id);
  const done = new Set(days.keys());
  const summary = summarizeHabit(habit, done, today);
  // Weekday shares mean little before every weekday has come round twice.
  const showWeekday = rateBetween(habit, done, habit.startDate, today, today).counted >= WEEKDAY_MIN_DAYS;
  const showMonthly = monthlyRates(habit, done, today).filter((m) => m.counted > 0).length >= 2;
  const isPinned = pickPinned(habits)?.id === habit.id;
  const archived = habit.archivedAt !== null;
  const dayUnit = t('pinned.unit');

  const archive = async () => {
    try {
      await archiveHabit(db, habit.id);
      navigate('/');
      toast({
        message: t('archive.done', { name: habitLabel(habit) }),
        action: { label: t('common.undo'), onClick: () => void restoreHabit(db, habit.id).catch(reportError) },
      });
    } catch (error) {
      reportError(error);
    }
  };

  const restore = async () => {
    try {
      await restoreHabit(db, habit.id);
      toast({ message: t('restore.done', { name: habitLabel(habit) }) });
    } catch (error) {
      reportError(error);
    }
  };

  return (
    <>
      <Link
        to="/"
        className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-ink-2 transition hover:bg-surface-2 hover:text-ink"
      >
        <ArrowLeft size={16} />
        {t('detail.back')}
      </Link>

      <header className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span aria-hidden className="size-3.5 shrink-0 rounded-[4px]" style={{ background: habitColorVar(habit.color) }} />
            <h1 className="truncate text-2xl font-semibold text-ink">
              <HabitName habit={habit} />
            </h1>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
            <span>{t('detail.since', { date: fmt.long(habit.startDate) })}</span>
            {habit.nextDayConfirm ? <Tag>{t('detail.nextDayTag')}</Tag> : null}
            {habit.private ? <Tag>{t('detail.privateTag')}</Tag> : null}
            {isPinned ? <Tag>{t('detail.pinnedTag')}</Tag> : null}
            {archived ? <Tag>{t('detail.archivedTag')}</Tag> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center">
          <IconButton label={t('common.edit')} onClick={() => setEditing(true)}>
            <Pencil size={18} />
          </IconButton>
          {!archived ? (
            <IconButton
              label={t(isPinned ? 'detail.unpin' : 'detail.pin')}
              onClick={() => setPinned(db, habit.id, !isPinned).catch(reportError)}
            >
              {isPinned ? <PinOff size={18} /> : <Pin size={18} />}
            </IconButton>
          ) : null}
          {archived ? (
            <IconButton label={t('common.restore')} onClick={restore}>
              <ArchiveRestore size={18} />
            </IconButton>
          ) : (
            <IconButton label={t('common.archive')} onClick={archive}>
              <Archive size={18} />
            </IconButton>
          )}
          <IconButton label={t('common.delete')} onClick={() => setConfirmDelete(true)} className="hover:!text-danger">
            <Trash2 size={18} />
          </IconButton>
        </div>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label={t('detail.current')} value={summary.current} unit={dayUnit} />
        <StatTile label={t('detail.best')} value={summary.best} unit={dayUnit} />
        <StatTile label={t('detail.total')} value={summary.total} unit={t('detail.timesUnit')} />
        <StatTile
          label={t('detail.rate')}
          value={summary.rate === null ? t('detail.rateEmpty') : fmt.percent(summary.rate)}
        />
      </section>

      <div className="mt-4 flex flex-col gap-4">
        <HeatmapCard habit={habit} days={days} today={today} />
        <div className="grid gap-4 sm:grid-cols-2">
          <RateMeters habit={habit} done={done} today={today} />
          {showWeekday ? (
            <WeekdayRateChart habit={habit} done={done} today={today} />
          ) : (
            <p className="grid place-items-center rounded-2xl border border-dashed border-line-strong p-4 text-center text-[13px] text-ink-3">
              {t('habitChart.weekdayWait', { n: WEEKDAY_MIN_DAYS })}
            </p>
          )}
        </div>
        {showMonthly ? <MonthlyRateChart habit={habit} done={done} today={today} /> : null}
      </div>

      <section className="mt-6 rounded-3xl border border-line bg-surface p-4 sm:p-6" aria-label={t('detail.calendar')}>
        <MonthCalendar habit={habit} days={days} today={today} onToggle={(date, done) => toggleDay(habit, date, done)} />
        <p className="mt-3 text-[12px] text-ink-3">{t('detail.calendarHint')}</p>
      </section>

      {dialog}
      {editing ? <HabitFormModal habit={habit} defaultColor={habit.color} onClose={() => setEditing(false)} /> : null}
      {confirmDelete ? (
        <ConfirmDialog
          tone="danger"
          title={t('delete.title', { name: habitLabel(habit) })}
          body={t('delete.body')}
          confirmLabel={t('common.delete')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            try {
              await deleteHabit(db, habit.id);
              toast({ message: t('delete.done', { name: habitLabel(habit) }) });
              navigate('/');
            } catch (error) {
              reportError(error);
            }
          }}
        />
      ) : null}
    </>
  );
}

function Tag({ children }: { children: string }) {
  return <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">{children}</span>;
}
