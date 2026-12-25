import { useId, useRef, useState, type FormEvent } from 'react';
import { useDb } from '../../db/DbContext';
import { addClass, addTask, deleteClass, deleteTask, scheduleIdea, updateClass, updateTask } from '../../db/plannerRepo';
import { DomainError, type DomainErrorCode } from '../../domain/errors';
import { blockError, DEFAULT_BLOCK, FIRST_STEP_MAX, PLAN_FISH, type PlanClass, type PlanKind, type PlanTask } from '../../domain/planner';
import { useI18n, type MessageKey } from '../../i18n';
import { addDays, type DateStr } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { useReportError } from '../habit/useReportError';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

const LENGTHS = [15, 30, 45, 60, 90, 120];
/** Any Monday, for weekday names. */
const A_MONDAY = '2026-12-21';

export type BlockForm =
  | { kind: 'task'; task?: PlanTask; date: DateStr; start: string; minutes?: number; planKind?: PlanKind; /** Giving a list item a time: prefilled, and it leaves the list. */ idea?: { id: string; title: string } }
  | { kind: 'class'; block?: PlanClass; start?: string; weekday?: number };

const field =
  'h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink pointer-coarse:text-base outline-none transition placeholder:text-ink-3 focus:border-accent';
const chip = (on: boolean) =>
  `h-9 rounded-lg border px-3 text-[13px] font-medium transition ${on ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface-2 text-ink-2 hover:border-line-strong'}`;

/** Add or edit a planner task, or a weekly fixed block (class). */
export function BlockFormModal({
  form,
  onClose,
  title: titleOverride,
  intro,
  cancelLabel,
}: {
  form: BlockForm;
  onClose: () => void;
  /** For the morning question: its own heading, a line under it, and "skip". */
  title?: string;
  intro?: string;
  cancelLabel?: string;
}) {
  const db = useDb();
  const today = useToday();
  const report = useReportError();
  const { t, fmt } = useI18n();
  const ids = { title: useId(), start: useId(), minutes: useId(), step: useId(), err: useId() };
  const titleRef = useRef<HTMLInputElement>(null);
  const existing = form.kind === 'task' ? form.task : form.block;

  const [title, setTitle] = useState(existing?.title ?? (form.kind === 'task' ? form.idea?.title : undefined) ?? '');
  const [start, setStart] = useState(existing?.start ?? form.start ?? '09:00');
  const [minutes, setMinutes] = useState(existing?.minutes ?? (form.kind === 'task' ? form.minutes : undefined) ?? (form.kind === 'class' ? 90 : DEFAULT_BLOCK));
  const [date, setDate] = useState<DateStr>(form.kind === 'task' ? (form.task?.date ?? form.date) : today);
  const [weekdays, setWeekdays] = useState<number[]>(form.kind === 'class' ? (form.block?.weekdays ?? (form.weekday !== undefined ? [form.weekday] : [])) : []);
  const [planKind, setPlanKind] = useState<PlanKind>(form.kind === 'task' ? (form.task?.kind ?? form.planKind ?? 'task') : 'task');
  const [firstStep, setFirstStep] = useState(form.kind === 'task' ? (form.task?.firstStep ?? '') : '');
  const [error, setError] = useState<DomainErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = { title, start, minutes };
    const code = blockError(input) ?? (form.kind === 'class' && weekdays.length === 0 ? 'plan-weekdays' : null);
    if (code) {
      setError(code);
      if (code.startsWith('plan-title')) titleRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      if (form.kind === 'task') {
        const step = planKind === 'task' ? firstStep : '';
        if (form.task) await updateTask(db, form.task.id, { ...input, firstStep: step });
        else if (form.idea) await scheduleIdea(db, form.idea.id, { ...input, date, kind: planKind, firstStep: step }, today);
        else await addTask(db, { ...input, date, kind: planKind, firstStep: step }, today);
      } else if (form.block) await updateClass(db, form.block.id, { ...input, weekdays });
      else await addClass(db, { ...input, weekdays });
      onClose();
    } catch (err) {
      if (err instanceof DomainError) setError(err.code);
      else report(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const done = form.kind === 'task' ? (form.task ? deleteTask(db, form.task.id) : null) : form.block ? deleteClass(db, form.block.id) : null;
    done?.then(onClose).catch(report);
  };

  const isBlock = form.kind === 'task' && planKind === 'block';
  const heading: MessageKey =
    form.kind === 'task'
      ? isBlock
        ? form.task
          ? 'plan.editBlock'
          : 'plan.addBlock'
        : form.task
          ? 'plan.editTask'
          : 'plan.addTask'
      : form.block
        ? 'plan.editClass'
        : 'plan.addClass';
  const formId = `${ids.title}-form`;

  return (
    <Modal
      title={titleOverride ?? t(heading)}
      onClose={onClose}
      initialFocus={titleRef}
      footer={
        <>
          {existing ? (
            <Button variant="danger" className="mr-auto" onClick={remove}>
              {t('common.delete')}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onClose}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId} disabled={busy}>
            {existing ? t('common.save') : t('plan.add')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-4" noValidate>
        {intro ? <p className="-mt-1 text-[13px] leading-relaxed text-ink-2">{intro}</p> : null}
        {form.kind === 'task' && !form.task ? (
          <div role="group" aria-label={t('plan.kindLabel')} className="flex rounded-xl border border-line bg-surface-2 p-1">
            {(['task', 'block'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={planKind === k}
                onClick={() => setPlanKind(k)}
                className={`flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${planKind === k ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'}`}
              >
                {t(k === 'task' ? 'plan.kindTask' : 'plan.kindBlock')}
              </button>
            ))}
          </div>
        ) : null}
        <div>
          <label htmlFor={ids.title} className="mb-1.5 block text-[13px] font-medium text-ink-2">
            {t(form.kind === 'task' && !isBlock ? 'plan.whatTask' : 'plan.whatClass')}
          </label>
          <input
            ref={titleRef}
            id={ids.title}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(null);
            }}
            placeholder={t(form.kind === 'class' ? 'plan.classPlaceholder' : isBlock ? 'plan.blockPlaceholder' : 'plan.taskPlaceholder')}
            maxLength={80}
            enterKeyHint="done"
            className={field}
            aria-describedby={error ? ids.err : undefined}
          />
          {form.kind === 'task' && !form.task ? (
            <p className="mt-1.5 text-[12px] text-ink-3">{t(isBlock ? 'plan.blockHint' : 'plan.voiceHint', { fish: PLAN_FISH })}</p>
          ) : null}
        </div>

        {form.kind === 'task' && !isBlock ? (
          <div>
            <label htmlFor={ids.step} className="mb-1.5 block text-[13px] font-medium text-ink-2">
              {t('plan.firstStep')}
            </label>
            <input
              id={ids.step}
              value={firstStep}
              onChange={(e) => {
                setFirstStep(e.target.value);
                setError(null);
              }}
              placeholder={t('plan.firstStepPlaceholder')}
              maxLength={FIRST_STEP_MAX}
              enterKeyHint="done"
              className={field}
            />
          </div>
        ) : null}

        {form.kind === 'task' && !form.task ? (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ink-2">{t('plan.day')}</legend>
            <div className="flex gap-2">
              {[today, addDays(today, 1)].map((d, i) => (
                <button key={d} type="button" aria-pressed={date === d} className={chip(date === d)} onClick={() => setDate(d)}>
                  {t(i === 0 ? 'plan.today' : 'plan.tomorrow')} · {fmt.weekdayShort(d)}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        {form.kind === 'class' ? (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ink-2">{t('plan.weekdays')}</legend>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                const on = weekdays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    className={`${chip(on)} min-w-10`}
                    onClick={() => {
                      setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d]);
                      setError(null);
                    }}
                  >
                    {fmt.weekdayShort(addDays(A_MONDAY, d))}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <div className="grid grid-cols-[8rem_1fr] items-start gap-3">
          <div>
            <label htmlFor={ids.start} className="mb-1.5 block text-[13px] font-medium text-ink-2">
              {t('plan.start')}
            </label>
            <input
              id={ids.start}
              type="time"
              step={300}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setError(null);
              }}
              className={`${field} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor={ids.minutes} className="mb-1.5 block text-[13px] font-medium text-ink-2">
              {t('plan.length')}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {LENGTHS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={minutes === m}
                  className={chip(minutes === m)}
                  onClick={() => {
                    setMinutes(m);
                    setError(null);
                  }}
                >
                  {t('plan.minutesShort', { n: m })}
                </button>
              ))}
              <input
                id={ids.minutes}
                type="number"
                inputMode="numeric"
                min={5}
                max={720}
                step={5}
                value={minutes}
                onChange={(e) => {
                  setMinutes(Number(e.target.value));
                  setError(null);
                }}
                aria-label={t('plan.lengthMinutes')}
                className="h-9 w-20 rounded-lg border border-line bg-surface-2 px-2 text-center text-[13px] tabular-nums text-ink outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        {error ? (
          <p id={ids.err} role="alert" className="text-[13px] text-danger">
            {t(`error.${error}` as MessageKey, { max: 80 })}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
