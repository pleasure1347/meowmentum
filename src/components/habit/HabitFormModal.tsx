import { useId, useRef, useState, type FormEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useDb } from '../../db/DbContext';
import { createHabit, updateHabit, type HabitInput } from '../../db/habitsRepo';
import { DomainError } from '../../domain/errors';
import { FOCUS_GOAL_MAX, FOCUS_GOAL_MIN } from '../../domain/focus';
import { HABIT_COLORS, habitColorVar, habitOnColorVar, type HabitColor } from '../../domain/habitColors';
import { HABIT_NAME_MAX } from '../../domain/habitDays';
import type { Habit } from '../../domain/types';
import { useI18n, type MessageKey } from '../../i18n';
import { useToday } from '../../lib/today';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Switch } from '../ui/Switch';
import { useReportError } from './useReportError';

interface HabitFormModalProps {
  /** Edit this habit; omit to create a new one. */
  habit?: Habit;
  /** Color preselected for a new habit. */
  defaultColor: HabitColor;
  onClose: () => void;
  onSaved?: (habit: Habit | null) => void;
}

type FieldErrors = Partial<Record<'name' | 'startDate', string>>;

const GOAL_CHOICES = Array.from({ length: FOCUS_GOAL_MAX - FOCUS_GOAL_MIN + 1 }, (_, i) => FOCUS_GOAL_MIN + i);
/** Goal offered when the switch is first turned on: a classic four-pomodoro day. */
const DEFAULT_GOAL = 4;

export function HabitFormModal({ habit, defaultColor, onClose, onSaved }: HabitFormModalProps) {
  const db = useDb();
  const today = useToday();
  const { t } = useI18n();
  const reportError = useReportError();
  const ids = {
    name: useId(),
    start: useId(),
    nextDay: useId(),
    nextDayHelp: useId(),
    focus: useId(),
    focusHelp: useId(),
    focusCount: useId(),
    pin: useId(),
    pinHelp: useId(),
    priv: useId(),
    privHelp: useId(),
    reminder: useId(),
    reminderHelp: useId(),
  };
  const nameRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<HabitInput>(() => ({
    name: habit?.name ?? '',
    color: habit?.color ?? defaultColor,
    startDate: habit?.startDate ?? today,
    nextDayConfirm: habit?.nextDayConfirm ?? false,
    pinned: habit ? habit.pinnedAt !== null : false,
    focusGoal: habit?.focusGoal ?? null,
    private: habit?.private ?? false,
    reminder: habit?.reminder ?? null,
  }));
  // Turning the goal off and on again brings back the number picked before.
  const lastGoal = useRef(habit?.focusGoal ?? DEFAULT_GOAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof HabitInput>(key: K, value: HabitInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    // A next-day habit is never reminded about, so it keeps no reminder time.
    const input = form.nextDayConfirm ? { ...form, reminder: null } : form;
    try {
      if (habit) {
        await updateHabit(db, habit.id, input, today);
        onSaved?.(null);
      } else {
        // Keep the write outside `onSaved?.(...)`: an optional call skips
        // evaluating its arguments when the callback is absent.
        const created = await createHabit(db, input, today);
        onSaved?.(created);
      }
      onClose();
    } catch (error) {
      if (error instanceof DomainError) {
        const message = t(`error.${error.code}` as MessageKey, error.detail);
        if (error.code === 'name-empty' || error.code === 'name-too-long') {
          setErrors({ name: message });
          nameRef.current?.focus();
          return;
        }
        if (error.code === 'start-invalid' || error.code === 'start-after-records') {
          setErrors({ startDate: message });
          return;
        }
      }
      reportError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t(habit ? 'form.editTitle' : 'form.newTitle')} onClose={onClose} initialFocus={nameRef}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor={ids.name} className="mb-1.5 block text-[13px] font-medium text-ink-2">
            {t('form.name')}
          </label>
          <input
            id={ids.name}
            ref={nameRef}
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            maxLength={HABIT_NAME_MAX + 10}
            placeholder={t('form.namePlaceholder')}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${ids.name}-err` : undefined}
            className="h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink pointer-coarse:text-base outline-none transition placeholder:text-ink-3 focus:border-accent"
          />
          {errors.name ? (
            <p id={`${ids.name}-err`} className="mt-1.5 text-[13px] text-danger">
              {errors.name}
            </p>
          ) : null}
        </div>

        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">{t('form.color')}</legend>
          <div className="grid max-w-[22rem] grid-cols-8 gap-2">
            {HABIT_COLORS.map((color) => {
              const selected = form.color === color;
              return (
                <label
                  key={color}
                  title={t(`color.${color}`)}
                  className="relative grid aspect-square w-full cursor-pointer place-items-center rounded-xl transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
                  style={{ background: habitColorVar(color), color: habitOnColorVar(color) }}
                >
                  <input
                    type="radio"
                    name="habit-color"
                    value={color}
                    checked={selected}
                    onChange={() => set('color', color)}
                    className="sr-only"
                    aria-label={t(`color.${color}`)}
                  />
                  {selected ? <Check size={18} strokeWidth={3} /> : null}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor={ids.start} className="mb-1.5 block text-[13px] font-medium text-ink-2">
            {t('form.startDate')}
          </label>
          <input
            id={ids.start}
            type="date"
            value={form.startDate}
            max={today}
            onChange={(e) => set('startDate', e.target.value)}
            aria-invalid={errors.startDate ? true : undefined}
            className="h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink pointer-coarse:text-base outline-none transition focus:border-accent"
          />
          <p className={`mt-1.5 text-[13px] ${errors.startDate ? 'text-danger' : 'text-ink-3'}`}>
            {errors.startDate ?? t('form.startDateHelp')}
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-line bg-surface-2/60 p-4">
          {habit?.autoCheck === 'sleep' ? (
            <p className="text-[13px] leading-relaxed text-ink-2">{t('form.autoSleepNote')}</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p id={ids.focus} className="text-sm font-medium text-ink">
                    {t('form.focusGoal')}
                  </p>
                  <p id={ids.focusHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                    {t('form.focusGoalHelp')}
                  </p>
                </div>
                <Switch
                  checked={form.focusGoal != null}
                  onChange={(v) => set('focusGoal', v ? lastGoal.current : null)}
                  labelledBy={ids.focus}
                  describedBy={ids.focusHelp}
                />
              </div>
              {form.focusGoal != null ? (
                <div className="relative">
                  <label htmlFor={ids.focusCount} className="sr-only">
                    {t('form.focusGoalLabel')}
                  </label>
                  <select
                    id={ids.focusCount}
                    value={form.focusGoal}
                    onChange={(e) => {
                      lastGoal.current = Number(e.target.value);
                      set('focusGoal', lastGoal.current);
                    }}
                    className="h-11 w-full appearance-none rounded-xl border border-line bg-surface px-3.5 pr-10 text-[15px] text-ink outline-none transition focus:border-accent pointer-coarse:text-base"
                  >
                    {GOAL_CHOICES.map((n) => (
                      <option key={n} value={n}>
                        {t('form.focusGoalCount', { n })}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
                </div>
              ) : (
                // A pomodoro goal settles the day by itself, so it has no next-day confirmation.
                <>
                  <div className="h-px bg-line" />
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p id={ids.nextDay} className="text-sm font-medium text-ink">
                        {t('form.nextDayConfirm')}
                      </p>
                      <p id={ids.nextDayHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                        {t('form.nextDayConfirmHelp')}
                      </p>
                    </div>
                    <Switch
                      checked={form.nextDayConfirm}
                      onChange={(v) => set('nextDayConfirm', v)}
                      labelledBy={ids.nextDay}
                      describedBy={ids.nextDayHelp}
                    />
                  </div>
                </>
              )}
            </>
          )}
          <div className="h-px bg-line" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id={ids.pin} className="text-sm font-medium text-ink">
                {t('form.pinned')}
              </p>
              <p id={ids.pinHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                {t('form.pinnedHelp')}
              </p>
            </div>
            <Switch checked={form.pinned} onChange={(v) => set('pinned', v)} labelledBy={ids.pin} describedBy={ids.pinHelp} />
          </div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p id={ids.priv} className="text-sm font-medium text-ink">
                {t('form.private')}
              </p>
              <p id={ids.privHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                {t('form.privateHelp')}
              </p>
            </div>
            <Switch
              checked={form.private ?? false}
              onChange={(v) => set('private', v)}
              labelledBy={ids.priv}
              describedBy={ids.privHelp}
            />
          </div>
          {/* Next-day habits and 早睡 are never reminded about (SPEC 实现备注), so they get no time. */}
          {!form.nextDayConfirm && habit?.autoCheck !== 'sleep' ? (
            <div>
              <label htmlFor={ids.reminder} className="text-sm font-medium text-ink">
                {t('form.reminder')}
              </label>
              <p id={ids.reminderHelp} className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
                {t('form.reminderHelp')}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id={ids.reminder}
                  type="time"
                  value={form.reminder ?? ''}
                  aria-describedby={ids.reminderHelp}
                  onChange={(e) => set('reminder', e.target.value === '' ? null : e.target.value)}
                  className="h-10 w-36 rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] tabular-nums text-ink outline-none transition focus:border-accent"
                />
                {form.reminder ? (
                  <Button variant="ghost" size="sm" onClick={() => set('reminder', null)}>
                    {t('form.reminderClear')}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {t(habit ? 'common.save' : 'common.create')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
