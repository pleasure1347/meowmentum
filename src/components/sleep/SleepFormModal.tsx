import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { playSfx } from '../../audio/sfx';
import { useDb, useSleepHabitChecked } from '../../db/DbContext';
import { isAlive } from '../../db/db';
import { deleteSleep, loadSleepGoal, saveSleep } from '../../db/sleepRepo';
import { HABIT_FISH } from '../../domain/economy';
import { DomainError, type DomainErrorCode } from '../../domain/errors';
import {
  isEarlyBedtime,
  isTimeStr,
  lastNight,
  SLEEP_FISH,
  SLEEP_NOTE_MAX,
  SLEEP_QUALITIES,
  sleepFormDefaults,
  sleepMinutes,
  sleepSourceFor,
  type SleepGoal,
  type SleepInput,
  type SleepRecord,
} from '../../domain/sleep';
import { useI18n, type MessageKey } from '../../i18n';
import { isDateStr, type DateStr } from '../../lib/dates';
import { useToday } from '../../lib/today';
import { useReportError } from '../habit/useReportError';
import { Fish } from '../pixel/Fish';
import { Star } from '../pixel/SleepSprites';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { habitLabelNow } from '../../lib/privacy';

type Field = 'night' | 'times' | 'quality' | 'note';

const FIELD_OF: Partial<Record<DomainErrorCode, Field>> = {
  'sleep-night': 'night',
  'sleep-time': 'times',
  'sleep-zero': 'times',
  'sleep-too-long': 'times',
  'sleep-quality': 'quality',
  'sleep-note-too-long': 'note',
};

const INPUT =
  'h-11 w-full rounded-xl border border-line bg-surface-2 px-3.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-accent pointer-coarse:text-base';

export interface SleepFormModalProps {
  night: DateStr;
  /** Let the user pick another night (recording from the sleep page). */
  nightEditable: boolean;
  /** Opened right after checking in: offers "skip" instead of "cancel". */
  afterCheckIn: boolean;
  onClose: () => void;
}

/** Record or edit one night's sleep (SPEC §5). */
export function SleepFormModal({ night: firstNight, nightEditable, afterCheckIn, onClose }: SleepFormModalProps) {
  const db = useDb();
  const today = useToday();
  const { t, fmt } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const habitChecked = useSleepHabitChecked();
  const ids = { night: useId(), bed: useId(), wake: useId(), note: useId(), quality: useId(), times: useId() };
  const bedRef = useRef<HTMLInputElement>(null);
  /** The night picked last. Typing a date changes it once per keystroke, so an older lookup can answer late. */
  const latestNight = useRef<string>(firstNight);
  // Load once per night; a changing error reporter must not reload (and wipe) the form.
  const reportRef = useRef(reportError);
  useEffect(() => {
    reportRef.current = reportError;
  }, [reportError]);

  const [form, setForm] = useState<SleepInput | null>(null);
  const [goal, setGoal] = useState<SleepGoal | null>(null);
  /** The selected night's live record, when editing. */
  const [own, setOwn] = useState<SleepRecord | null>(null);
  const [error, setError] = useState<{ field: Field; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [existing, latest, g] = await Promise.all([
        db.sleep.get(firstNight),
        db.sleep.orderBy('night').reverse().filter((r) => r.deletedAt === null).first(),
        loadSleepGoal(db),
      ]);
      if (cancelled) return;
      const mine = isAlive(existing) ? existing : undefined;
      setOwn(mine ?? null);
      setGoal(g);
      setForm(sleepFormDefaults(firstNight, mine, latest, g));
    })().catch((err: unknown) => reportRef.current(err));
    return () => {
      cancelled = true;
    };
  }, [db, firstNight]);

  if (!form || !goal) return null;

  const set = <K extends keyof SleepInput>(key: K, value: SleepInput[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  /** Switching to a night that already has a record turns the form into editing it. */
  const changeNight = async (night: string) => {
    latestNight.current = night;
    set('night', night);
    setConfirmingDelete(false);
    if (!isDateStr(night)) return;
    const existing = await db.sleep.get(night);
    // A newer pick came in meanwhile: loading this night now would undo it.
    if (latestNight.current !== night) return;
    if (isAlive(existing)) {
      setOwn(existing);
      setForm(sleepFormDefaults(night, existing, undefined, goal));
    } else {
      setOwn(null);
    }
  };

  const timesValid = isTimeStr(form.bedtime) && isTimeStr(form.wake);
  const minutes = timesValid ? sleepMinutes(form.bedtime, form.wake) : 0;
  const early = timesValid ? isEarlyBedtime(form.bedtime, goal.bedtime) : false;
  const earns = !own && isDateStr(form.night) && sleepSourceFor(form.night, today) === 'on-time';
  // Last night's record pays +2; an early night also checks the 早睡 habit for +2 more.
  const fishOnSave = SLEEP_FISH + (early && habitChecked ? HABIT_FISH : 0);
  const fieldError = (field: Field) => (error?.field === field ? error.message : null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await saveSleep(db, form, today, t('sleep.habitName'));
      playSfx(result.earned > 0 ? 'coin' : 'check');
      toast({ message: result.earned > 0 ? t('sleep.savedEarn', { fish: result.earned }) : t('sleep.saved') });
      if (result.habitCreated) toast({ message: t('sleep.habitCreated', { name: habitLabelNow(result.habitCreated) }) });
      onClose();
    } catch (err) {
      const field = err instanceof DomainError ? FIELD_OF[err.code] : undefined;
      if (err instanceof DomainError && field) {
        setError({ field, message: t(`error.${err.code}` as MessageKey, err.detail) });
        return;
      }
      reportError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await deleteSleep(db, form.night, today);
      toast({ message: t('sleep.deleted') });
      onClose();
    } catch (err) {
      reportError(err);
    }
  };

  const title = afterCheckIn ? t('sleep.afterCheckInTitle') : own ? t('sleep.editTitle') : t('sleep.recordTitle');
  const durationText = t('common.hm', { h: Math.floor(minutes / 60), m: minutes % 60 });

  return (
    <Modal title={title} onClose={onClose} initialFocus={bedRef}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {nightEditable ? (
          <div>
            <label htmlFor={ids.night} className="mb-1.5 block text-[13px] font-medium text-ink-2">
              {t('sleep.night')}
            </label>
            <input
              id={ids.night}
              type="date"
              value={form.night}
              max={lastNight(today)}
              onChange={(e) => changeNight(e.target.value).catch(reportError)}
              aria-invalid={fieldError('night') ? true : undefined}
              className={INPUT}
            />
            <p className={`mt-1.5 text-[13px] ${fieldError('night') ? 'text-danger' : 'text-ink-3'}`}>
              {fieldError('night') ?? t('sleep.nightHelp')}
            </p>
          </div>
        ) : (
          <p className="-mt-1 text-[13px] text-ink-2">{t('sleep.nightOf', { date: fmt.weekdayLong(form.night) })}</p>
        )}

        <div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={ids.bed} className="mb-1.5 block text-[13px] font-medium text-ink-2">
                {t('sleep.bedtime')}
              </label>
              <input
                id={ids.bed}
                ref={bedRef}
                type="time"
                value={form.bedtime}
                onChange={(e) => set('bedtime', e.target.value)}
                aria-invalid={fieldError('times') ? true : undefined}
                aria-describedby={ids.times}
                className={`${INPUT} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor={ids.wake} className="mb-1.5 block text-[13px] font-medium text-ink-2">
                {t('sleep.wake')}
              </label>
              <input
                id={ids.wake}
                type="time"
                value={form.wake}
                onChange={(e) => set('wake', e.target.value)}
                aria-invalid={fieldError('times') ? true : undefined}
                aria-describedby={ids.times}
                className={`${INPUT} tabular-nums`}
              />
            </div>
          </div>
          <p id={ids.times} className="mt-1.5 text-[13px]" aria-live="polite">
            {fieldError('times') ? (
              <span className="text-danger">{fieldError('times')}</span>
            ) : timesValid && minutes > 0 ? (
              <>
                <span className="text-ink-2">{t('sleep.slept', { duration: durationText })}</span>
                <span className="text-ink-3"> · </span>
                <span className={early ? 'text-clover' : 'text-ink-3'}>
                  {early ? t('sleep.early', { goal: goal.bedtime }) : t('sleep.late', { goal: goal.bedtime })}
                </span>
              </>
            ) : null}
          </p>
        </div>

        <fieldset>
          <legend id={ids.quality} className="mb-2 text-[13px] font-medium text-ink-2">
            {t('sleep.quality')}
          </legend>
          <div className="flex items-center gap-3">
            <div className="flex gap-1">
              {SLEEP_QUALITIES.map((n) => (
                <label
                  key={n}
                  className="grid size-9 cursor-pointer place-items-center rounded-lg transition hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
                >
                  <input
                    type="radio"
                    name={`${ids.quality}-q`}
                    value={n}
                    checked={form.quality === n}
                    onChange={() => set('quality', n)}
                    className="sr-only"
                    aria-label={t('sleep.qualityOption', { n, label: t(`sleep.quality${n}`) })}
                  />
                  <Star lit={n <= form.quality} scale={2} />
                </label>
              ))}
            </div>
            <span className="text-[13px] text-ink-2">{t(`sleep.quality${form.quality}` as MessageKey)}</span>
          </div>
          {fieldError('quality') ? <p className="mt-1.5 text-[13px] text-danger">{fieldError('quality')}</p> : null}
        </fieldset>

        <div>
          <label htmlFor={ids.note} className="mb-1.5 block text-[13px] font-medium text-ink-2">
            {t('sleep.note')}
          </label>
          <input
            id={ids.note}
            value={form.note}
            onChange={(e) => set('note', e.target.value)}
            maxLength={SLEEP_NOTE_MAX + 10}
            placeholder={t('sleep.notePlaceholder')}
            autoComplete="off"
            aria-invalid={fieldError('note') ? true : undefined}
            className={INPUT}
          />
          {fieldError('note') ? <p className="mt-1.5 text-[13px] text-danger">{fieldError('note')}</p> : null}
        </div>

        {confirmingDelete ? (
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl bg-danger-soft/60 p-3">
            <p className="mr-auto text-[13px] text-ink">{t('sleep.deleteConfirm')}</p>
            <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(false)}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" variant="danger" onClick={() => void remove()}>
              {t('sleep.delete')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {own ? (
              <Button variant="ghost" className="mr-auto text-danger hover:text-danger" onClick={() => setConfirmingDelete(true)}>
                {t('sleep.delete')}
              </Button>
            ) : null}
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" onClick={onClose}>
                {afterCheckIn ? t('sleep.skip') : t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {t('common.save')}
                {earns ? (
                  <span className="flex items-center gap-1 rounded-md bg-black/15 px-1.5 py-0.5 text-[12px]">
                    +{fishOnSave} <Fish scale={1} />
                  </span>
                ) : null}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}
