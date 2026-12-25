import { PageHelp } from '../components/guide/PageHelp';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, Reorder, useDragControls, useReducedMotion } from 'motion/react';
import { GripVertical, Plus } from 'lucide-react';
import { playSfx } from '../audio/sfx';
import { resumePendingAutoplay } from '../audio/autoplay';
import { CheckInCard } from '../components/checkin/CheckInCard';
import { focusCatMood } from '../components/focus/focusMood';
import { useFocus } from '../components/focus/FocusProvider';
import { FocusSummaryRow } from '../components/focus/FocusSummaryRow';
import { useSleepForm } from '../components/sleep/SleepFormProvider';
import { SleepSummaryRow } from '../components/sleep/SleepSummaryRow';
import { TodayMoodCard } from '../components/journal/TodayMoodCard';
import { TodayPlanCard } from '../components/planner/TodayPlanCard';
import { DailyPlanPrompt } from '../components/planner/DailyPlanPrompt';
import { WeekReviewCard } from '../components/planner/WeekReviewCard';
import { HabitFormModal } from '../components/habit/HabitFormModal';
import { HabitRow } from '../components/habit/HabitRow';
import { PinnedHabitCard } from '../components/habit/PinnedHabitCard';
import { TodayProgress } from '../components/habit/TodayProgress';
import { useDayToggle } from '../components/habit/useDayToggle';
import { useReportError } from '../components/habit/useReportError';
import { Clover } from '../components/pixel/Clover';
import { CatCompanion, catMood } from '../components/pixel/CatCompanion';
import { PettableCat } from '../components/pixel/PettableCat';
import { Button } from '../components/ui/Button';
import {
  daysFor,
  useCheckIns,
  useCompletions,
  useDb,
  useDoneIndex,
  useHabits,
  useSleepRecords,
  type DoneIndex,
} from '../db/DbContext';
import { reorderHabits } from '../db/habitsRepo';
import { nextHabitColor } from '../domain/habitColors';
import { dueDay } from '../domain/habitDays';
import { pickPinned } from '../domain/pinned';
import { lastNight } from '../domain/sleep';
import { summarizeHabit, type HabitSummary } from '../domain/streak';
import type { Habit } from '../domain/types';
import { useI18n, type MessageKey } from '../i18n';
import type { DateStr } from '../lib/dates';
import { isDesktop } from '../lib/device';
import { whenNoDialogOpen } from '../lib/dialogs';
import { useToday } from '../lib/today';
import { IS_DEMO } from '../lib/demo';

function greetingKey(hour: number): MessageKey {
  if (hour < 5) return 'greeting.night';
  if (hour < 12) return 'greeting.morning';
  if (hour < 18) return 'greeting.afternoon';
  return 'greeting.evening';
}

export function TodayPage() {
  const habits = useHabits();
  const completions = useCompletions();
  const checkIns = useCheckIns();
  const sleepRecords = useSleepRecords();
  const openSleepForm = useSleepForm();
  const index = useDoneIndex(completions);
  const today = useToday();
  const { t, fmt } = useI18n();
  const { toggleDay, dialog } = useDayToggle();
  const focus = useFocus();
  const [formOpen, setFormOpen] = useState(false);

  const active = useMemo(() => (habits ?? []).filter((h) => h.archivedAt === null), [habits]);
  const summaries = useMemo(() => summarize(active, index, today), [active, index, today]);
  const loaded = habits !== undefined && completions !== undefined;
  const done = active.filter((h) => daysFor(index, h.id).has(dueDay(h, today))).length;
  const allDone = active.length > 0 && done === active.length;

  // Fanfare when the last habit gets checked — not when the page opens already done.
  const wasAllDone = useRef<boolean | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (wasAllDone.current === false && allDone) playSfx('allDone');
    wasAllDone.current = allDone;
  }, [loaded, allDone]);

  // The sleep question after check-in belongs to this page: leaving it (say,
  // through a milestone card's link to the wall) drops a question not yet asked.
  const cancelSleepAsk = useRef(() => {});
  useEffect(() => () => cancelSleepAsk.current(), []);

  if (!loaded) return null;

  const pinned = pickPinned(active);
  const listed = active.filter((h) => h.id !== pinned?.id);
  const checkedIn = (checkIns ?? []).some((c) => c.date === today);
  const onToggle = (habit: Habit) => (date: DateStr, next: boolean) => toggleDay(habit, date, next);

  return (
    <>
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-ink-2">
            {t(greetingKey(new Date().getHours()))} · {fmt.weekdayLong(today)}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="pixel pixel-36 text-ink">{t('nav.today')}</h1>
            <PageHelp page="today" />
          </div>
        </div>
        {active.length > 0 ? <TodayProgress done={done} total={active.length} /> : null}
      </header>

      {/* The day's plan leads: "do this now" is the first thing seen (SPEC §5c). */}
      <div className="mb-4">
        <TodayPlanCard />
        <WeekReviewCard />
        <DailyPlanPrompt />
      </div>

      {/* Phones and narrow windows: check-in, then the habits, then sleep and focus.
          Big screens: the habits on the left, in view at once; the rest beside them. */}
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_auto_1fr] xl:gap-x-6 xl:gap-y-3">
        <div className="xl:col-start-2 xl:row-start-1">
          <CheckInCard
            companion={
              <PettableCat>
                <CatCompanion mood={focusCatMood(focus.timer, focus.celebrating) ?? catMood(checkedIn, done, active.length)} />
              </PettableCat>
            }
            onCheckedIn={({ clover }) => {
              playSfx(clover ? 'clover' : 'checkin');
              resumePendingAutoplay();
              // On a computer, ask about last night right after checking in (SPEC §5),
              // once the reward animation has played, and after a milestone card if the
              // check-in brought one.
              const night = lastNight(today);
              if (isDesktop() && !(sleepRecords ?? []).some((r) => r.night === night)) {
                cancelSleepAsk.current();
                let stopWaiting = () => {};
                const timer = setTimeout(() => {
                  stopWaiting = whenNoDialogOpen(() => openSleepForm({ night, afterCheckIn: true }));
                }, clover ? 2600 : 1200);
                cancelSleepAsk.current = () => {
                  clearTimeout(timer);
                  stopWaiting();
                };
              }
            }}
            onSpend={() => playSfx('coin')}
          />
        </div>

        <div className="xl:col-start-1 xl:row-span-3 xl:row-start-1">
        {active.length === 0 ? (
          <EmptyState onAdd={() => setFormOpen(true)} />
        ) : (
          <div className="flex flex-col gap-3">
            <AnimatePresence initial={false}>{allDone ? <AllDoneBanner key="all-done" /> : null}</AnimatePresence>

            {pinned ? (
              <PinnedHabitCard
                habit={pinned}
                days={daysFor(index, pinned.id)}
                summary={summaries.get(pinned.id) ?? EMPTY_SUMMARY}
                today={today}
                onToggle={onToggle(pinned)}
              />
            ) : null}

            {listed.length > 0 ? (
              <HabitList
                habits={listed}
                pinnedId={pinned?.id ?? null}
                index={index}
                summaries={summaries}
                today={today}
                onToggle={onToggle}
              />
            ) : null}

            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-sm font-medium text-ink-2 transition hover:border-accent hover:bg-accent-soft hover:text-ink"
            >
              <Plus size={18} />
              {t('today.addHabit')}
            </button>
          </div>
        )}
        </div>

        <div className="flex flex-col gap-3 xl:col-start-2 xl:row-start-2">
          <SleepSummaryRow />
          <FocusSummaryRow />
          <TodayMoodCard />
        </div>
      </div>

      {formOpen ? (
        <HabitFormModal defaultColor={nextHabitColor(active.map((h) => h.color))} onClose={() => setFormOpen(false)} />
      ) : null}
      {dialog}
    </>
  );
}

const EMPTY_SUMMARY: HabitSummary = { current: 0, best: 0, total: 0, rate: null };

function summarize(habits: Habit[], index: DoneIndex, today: DateStr): Map<string, HabitSummary> {
  return new Map(habits.map((h) => [h.id, summarizeHabit(h, new Set(daysFor(index, h.id).keys()), today)]));
}

interface HabitListProps {
  habits: Habit[];
  pinnedId: string | null;
  index: DoneIndex;
  summaries: Map<string, HabitSummary>;
  today: DateStr;
  onToggle: (habit: Habit) => (date: DateStr, done: boolean) => void;
}

/** Drag (or arrow-key) reorderable list; the new order is saved when a drag ends. */
function HabitList({ habits, pinnedId, index, summaries, today, onToggle }: HabitListProps) {
  const db = useDb();
  const { t } = useI18n();
  const reportError = useReportError();
  const [order, setOrderState] = useState(() => habits.map((h) => h.id));
  const orderRef = useRef(order);
  const setOrder = (ids: string[]) => {
    orderRef.current = ids;
    setOrderState(ids);
  };
  const dragging = useRef(false);
  const incoming = habits.map((h) => h.id).join('|');

  useEffect(() => {
    // Follow the database unless the user is mid-drag.
    if (dragging.current) return;
    const ids = incoming.split('|');
    orderRef.current = ids;
    setOrderState(ids);
  }, [incoming]);

  const byId = new Map(habits.map((h) => [h.id, h]));
  const persist = (ids: string[]) =>
    reorderHabits(db, pinnedId ? [pinnedId, ...ids] : ids).catch(reportError);

  const move = (id: string, delta: number) => {
    const ids = [...orderRef.current];
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setOrder(ids);
    void persist(ids);
  };

  return (
    <Reorder.Group axis="y" values={order} onReorder={setOrder} as="ul" aria-label={t('today.listLabel')} className="flex flex-col gap-2">
      {order.map((id) => {
        const habit = byId.get(id);
        if (!habit) return null;
        return (
          <SortableHabit
            key={id}
            habit={habit}
            sortable={order.length > 1}
            onDragStart={() => (dragging.current = true)}
            onDragEnd={() => {
              dragging.current = false;
              void persist(orderRef.current);
            }}
            onMove={(delta) => move(id, delta)}
          >
            {(handle) => (
              <HabitRow
                habit={habit}
                days={daysFor(index, id)}
                summary={summaries.get(id) ?? EMPTY_SUMMARY}
                today={today}
                onToggle={onToggle(habit)}
                dragHandle={handle}
              />
            )}
          </SortableHabit>
        );
      })}
    </Reorder.Group>
  );
}

interface SortableHabitProps {
  habit: Habit;
  sortable: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (delta: number) => void;
  children: (handle: ReactNode) => ReactNode;
}

function SortableHabit({ habit, sortable, onDragStart, onDragEnd, onMove, children }: SortableHabitProps) {
  const controls = useDragControls();
  const { t } = useI18n();
  const reduceMotion = useReducedMotion();

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    }
  };

  const handle = sortable ? (
    <button
      type="button"
      aria-label={t('today.dragHandle', { name: habit.name })}
      title={t('today.dragHandle', { name: habit.name })}
      onPointerDown={(e) => controls.start(e)}
      onKeyDown={onKeyDown}
      className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-3 opacity-0 transition hover:text-ink-2 focus-visible:opacity-100 active:cursor-grabbing group-hover:opacity-100 pointer-coarse:opacity-100"
    >
      <GripVertical size={16} />
    </button>
  ) : (
    <span className="w-6 shrink-0" aria-hidden />
  );

  return (
    <Reorder.Item
      value={habit.id}
      dragListener={false}
      dragControls={controls}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      as="li"
      layout="position"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileDrag={{ scale: 1.015, zIndex: 20, boxShadow: '0 16px 40px -12px rgb(0 0 0 / 0.55)' }}
      className="relative rounded-2xl"
    >
      {children(handle)}
    </Reorder.Item>
  );
}

function AllDoneBanner() {
  const { t } = useI18n();
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="overflow-hidden"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-clover/30 bg-[color-mix(in_oklab,var(--clover)_10%,transparent)] px-4 py-3">
        <Clover scale={2} />
        <div>
          <p className="text-sm font-medium text-ink">{t('today.allDone')}</p>
          <p className="text-[13px] text-ink-2">{t('today.allDoneSub')}</p>
        </div>
      </div>
    </motion.div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center">
      <Clover scale={3} lit={0} />
      <h2 className="mt-5 text-lg font-semibold text-ink">{t('today.emptyTitle')}</h2>
      <p className="mt-1.5 max-w-xs text-sm text-ink-2">{t('today.emptyBody')}</p>
      <Button variant="primary" size="lg" className="mt-6" onClick={onAdd}>
        <Plus size={18} />
        {t('today.addHabit')}
      </Button>
      {/* A full page load: the demo starts on its own database. */}
      {!IS_DEMO ? (
        <a href={`${import.meta.env.BASE_URL}demo`} className="mt-4 rounded-md text-[13px] text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
          {t('demo.try')}
        </a>
      ) : null}
    </div>
  );
}
