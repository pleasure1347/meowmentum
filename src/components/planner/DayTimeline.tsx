import { useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { AlertTriangle, Check, GripVertical } from 'lucide-react';
import { useDb } from '../../db/DbContext';
import { updateTask } from '../../db/plannerRepo';
import { blocksFor, DAY_MINUTES, DEFAULT_BLOCK, dropStart, layoutBlocks, SNAP, snapDown, type PlacedBlock, type PlanClass, type PlanTask } from '../../domain/planner';
import { fromMinutes, toMinutes } from '../../domain/sleep';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { MASK, usePrivateMode } from '../../lib/privacy';
import { useReportError } from '../habit/useReportError';
import { IDEA_MIME } from './IdeaList';
import { usePlanActions } from './usePlanner';

/** Pixels per minute: an hour is 56 px. */
const PX = 56 / 60;
const MIN_HEIGHT = 22;

interface Drag {
  id: string;
  mode: 'move' | 'resize';
  y: number;
  start: number;
  minutes: number;
  /** Where it would land now. */
  nextStart: number;
  nextMinutes: number;
  moved: boolean;
}

const label = (m: number) => (m >= DAY_MINUTES ? '24:00' : fromMinutes(m));

/**
 * One day as a vertical timeline (SPEC §5c): tasks and weekly classes as
 * blocks, overlaps side by side, a line at the current time. Drag a task to
 * move it, its bottom edge to change its length (15-minute steps); tap a
 * free spot to add a task there. On touch screens a task moves by its grip,
 * so the timeline still scrolls.
 */
export function DayTimeline({
  date,
  today,
  now,
  tasks,
  classes,
  onEditTask,
  onEditClass,
  onAddAt,
  onDropIdea,
}: {
  date: DateStr;
  today: DateStr;
  now: number;
  tasks: PlanTask[];
  classes: PlanClass[];
  onEditTask: (task: PlanTask) => void;
  onEditClass: (block: PlanClass) => void;
  onAddAt: (minute: number) => void;
  /** A list item dropped at this minute (computer only). */
  onDropIdea?: (ideaId: string, minute: number) => void;
}) {
  const db = useDb();
  const report = useReportError();
  const actions = usePlanActions();
  const privateMode = usePrivateMode();
  const { t } = useI18n();
  const [drag, setDrag] = useState<Drag | null>(null);
  const justDragged = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  /** Where a list item being dragged over would start. */
  const [dropAt, setDropAt] = useState<number | null>(null);
  const isToday = date === today;

  const placed = useMemo(() => {
    const blocks = blocksFor(date, tasks, classes);
    if (drag) {
      const b = blocks.find((x) => x.id === drag.id);
      if (b) {
        b.start = drag.nextStart;
        b.end = drag.nextStart + drag.nextMinutes;
      }
    }
    // Drawn in a fixed order (positions are absolute): if a dragged block
    // passing another reordered the DOM, the browser would drop the drag.
    return layoutBlocks(blocks).sort((a, b) => (a.kind + a.id).localeCompare(b.kind + b.id));
  }, [date, tasks, classes, drag]);

  // Show from 07:00 (earlier if something starts earlier, or it is early now) to midnight.
  const earliest = Math.min(7 * 60, ...placed.map((b) => b.start), isToday ? now : DAY_MINUTES);
  const from = Math.floor(earliest / 60) * 60;
  const hours = Array.from({ length: (DAY_MINUTES - from) / 60 }, (_, i) => from + i * 60);
  const y = (m: number) => (m - from) * PX;

  // Open with the current time (or the first block) near the top.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Today: an hour back, or the start of a block still going, whichever is earlier.
    const focus = isToday ? Math.min(now - 60, ...placed.filter((b) => b.end > now).map((b) => b.start)) - 15 : Math.min(8 * 60 + 30, ...placed.map((b) => b.start)) - 30;
    el.scrollTop = Math.max(0, y(focus));
    // Only when the day changes, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const taskById = (id: string) => tasks.find((x) => x.id === id);

  const begin = (e: ReactPointerEvent, block: PlacedBlock, mode: Drag['mode']) => {
    if (e.button !== 0) return;
    const task = taskById(block.id);
    if (!task) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id: task.id, mode, y: e.clientY, start: block.start, minutes: block.end - block.start, nextStart: block.start, nextMinutes: block.end - block.start, moved: false });
  };

  /** Where the drag lands with the pointer at `clientY` (null: not moved far enough yet). */
  const landing = (d: Drag, clientY: number): Drag | null => {
    const dy = clientY - d.y;
    if (!d.moved && Math.abs(dy) < 4) return null;
    const delta = Math.round(dy / PX / SNAP) * SNAP;
    return d.mode === 'move'
      ? { ...d, nextStart: Math.min(Math.max(d.start + delta, 0), DAY_MINUTES - d.minutes), moved: true }
      : { ...d, nextMinutes: Math.min(Math.max(d.minutes + delta, SNAP), DAY_MINUTES - d.start), moved: true };
  };

  const move = (e: ReactPointerEvent) => {
    if (!drag) return;
    const next = landing(drag, e.clientY);
    if (next) setDrag(next);
  };

  const end = (e: ReactPointerEvent) => {
    if (!drag) return;
    // From the release point itself: a fast drag's last move may not have rendered yet.
    const final = landing(drag, e.clientY) ?? drag;
    const task = taskById(final.id);
    setDrag(null);
    if (!final.moved || !task) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 0);
    if (final.nextStart === final.start && final.nextMinutes === final.minutes) return;
    updateTask(db, task.id, { title: task.title, start: fromMinutes(final.nextStart), minutes: final.nextMinutes }).catch(report);
  };

  const pointerMinute = (clientY: number) => from + (clientY - (grid.current?.getBoundingClientRect().top ?? 0)) / PX;
  const carriesIdea = (e: ReactDragEvent) => onDropIdea !== undefined && Array.from(e.dataTransfer.types).includes(IDEA_MIME);

  return (
    <div
      ref={scroller}
      className={`relative max-h-[68vh] overflow-y-auto rounded-2xl border bg-surface ${dropAt !== null ? 'border-accent' : 'border-line'}`}
      data-testid="timeline"
      onDragOver={(e) => {
        if (!carriesIdea(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const minute = pointerMinute(e.clientY);
        if (!Number.isFinite(minute)) return;
        const at = toMinutes(dropStart(minute));
        if (at !== dropAt) setDropAt(at);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null);
      }}
      onDrop={(e) => {
        setDropAt(null);
        const id = e.dataTransfer.getData(IDEA_MIME);
        const minute = pointerMinute(e.clientY);
        if (!id || !onDropIdea || !Number.isFinite(minute)) return;
        e.preventDefault();
        onDropIdea(id, minute);
      }}
    >
      <div ref={grid} className="relative grid grid-cols-[3.25rem_1fr]" style={{ height: y(DAY_MINUTES) + 12 }}>
        {/* Hour labels and lines */}
        {hours.map((h) => (
          <div key={h} className="pointer-events-none absolute inset-x-0" style={{ top: y(h) }}>
            <span className="absolute left-2 -translate-y-1/2 text-[11px] tabular-nums text-ink-3" style={{ top: 0 }}>
              {h === from ? '' : label(h)}
            </span>
            <div className="ml-[3.25rem] border-t border-line" />
            <div className="ml-[3.25rem] border-t border-dashed border-line/50" style={{ marginTop: 30 * PX - 1 }} />
          </div>
        ))}

        {/* Free space: tap to add a task at that time */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          className="col-start-2 cursor-copy"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const minute = from + snapDown((e.clientY - rect.top) / PX);
            onAddAt(Math.min(minute, DAY_MINUTES - SNAP));
          }}
        />

        {/* Blocks */}
        <div className="pointer-events-none absolute inset-y-0 left-[3.25rem] right-2">
          {placed.map((b) => {
            const task = b.kind !== 'class' ? taskById(b.id) : undefined;
            const dragging = drag?.id === b.id;
            const top = y(b.start);
            const height = Math.max((b.end - b.start) * PX - 2, MIN_HEIGHT);
            const short = height < 40;
            const title = privateMode ? MASK : b.title;
            // Classes are fixed: only the task that runs into something gets the warning.
            const clash = b.clash && b.kind === 'task' && !b.done;
            return (
              <div
                key={`${b.kind}-${b.id}`}
                className={`pointer-events-auto absolute overflow-hidden rounded-lg text-left transition-shadow ${
                  b.kind === 'class'
                    ? 'plan-class border border-dashed border-line-strong text-ink-2'
                    : b.kind === 'block'
                      ? 'border border-line-strong bg-surface-3 text-ink-2'
                      : `border border-accent/40 bg-accent-soft text-ink ${b.done ? 'opacity-55' : ''}`
                } ${clash ? 'ring-1 ring-danger/60' : ''} ${dragging ? 'z-10 shadow-lg ring-2 ring-accent' : ''}`}
                style={{ top, height, left: `calc(${(b.column / b.columns) * 100}% + 4px)`, width: `calc(${100 / b.columns}% - 6px)` }}
                data-testid={`block-${b.kind}`}
              >
                <button
                  type="button"
                  className={`flex size-full items-start gap-1.5 px-2 text-left ${short ? 'py-0.5' : 'py-1.5'} ${b.kind !== 'class' ? 'pointer-fine:cursor-grab pointer-coarse:pr-6' : ''}`}
                  style={{ touchAction: 'pan-y' }}
                  onPointerDown={(e) => {
                    if (b.kind !== 'class' && e.pointerType !== 'touch') begin(e, b, 'move');
                  }}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={() => setDrag(null)}
                  onClick={() => {
                    if (justDragged.current) return;
                    if (task) onEditTask(task);
                    else {
                      const c = classes.find((x) => x.id === b.id);
                      if (c) onEditClass(c);
                    }
                  }}
                  aria-label={`${b.kind === 'class' ? t('plan.classTag') + ' · ' : b.kind === 'block' ? t('plan.blockTag') + ' · ' : ''}${title}, ${label(b.start)}–${label(b.end)}`}
                >
                  {b.kind === 'task' ? <span className="w-4 shrink-0" /> : null}
                  <span className={`min-w-0 flex-1 ${short ? 'flex items-baseline gap-1.5' : ''}`}>
                    <span className={`block truncate text-[13px] font-medium leading-tight ${b.done ? 'line-through' : ''}`}>{title}</span>
                    <span className="block shrink-0 text-[11px] tabular-nums leading-tight text-ink-3">
                      {label(b.start)}–{label(b.end)}
                      {b.kind === 'class' && !short ? ` · ${t('plan.classTag')}` : ''}
                    </span>
                  </span>
                  {clash ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-danger" aria-label={t('plan.clash')} /> : null}
                </button>

                {task ? (
                  <>
                    {b.kind === 'task' ? (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={b.done}
                      aria-label={t('plan.markDoneNamed', { name: title })}
                      onClick={() => actions.setDone(task.id, !b.done)}
                      className={`absolute left-1.5 grid size-4 place-items-center rounded border transition ${short ? 'top-1' : 'top-2'} ${
                        b.done ? 'border-accent bg-accent text-on-accent' : 'border-ink-3 bg-surface hover:border-accent'
                      }`}
                    >
                      {b.done ? <Check size={11} strokeWidth={3} /> : null}
                    </button>
                    ) : null}
                    <span
                      aria-hidden
                      className="absolute right-0.5 top-0.5 grid h-6 w-5 cursor-grab place-items-center rounded text-ink-3 pointer-fine:hidden"
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => begin(e, b, 'move')}
                      onPointerMove={move}
                      onPointerUp={end}
                      onPointerCancel={() => setDrag(null)}
                    >
                      <GripVertical size={13} />
                    </span>
                    <span
                      aria-hidden
                      className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => begin(e, b, 'resize')}
                      onPointerMove={move}
                      onPointerUp={end}
                      onPointerCancel={() => setDrag(null)}
                    />
                  </>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Where a dragged list item would land */}
        {dropAt !== null ? (
          <div
            className="pointer-events-none absolute left-[3.25rem] right-2 z-10 rounded-lg border-2 border-dashed border-accent bg-accent-soft px-2 py-1 text-[12px] font-medium text-ink"
            style={{ top: y(dropAt), height: DEFAULT_BLOCK * PX - 2 }}
          >
            {t('plan.ideaDropHere', { time: label(dropAt) })}
          </div>
        ) : null}

        {/* Now line */}
        {isToday && now >= from ? (
          <div className="pointer-events-none absolute left-[2.9rem] right-0 z-20 flex items-center" style={{ top: y(now) }} aria-hidden>
            <span className="size-2 -translate-x-1/2 rounded-full bg-danger" />
            <span className="h-px flex-1 bg-danger" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
