import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { cycleState, elapsedMs, FOCUS_FISH, formatClock, MINUTE, remainingMs } from '../../domain/focus';
import { useI18n, type MessageKey } from '../../i18n';
import { useToday } from '../../lib/today';
import { CatCompanion, type CatMood } from '../pixel/CatCompanion';
import { Fish } from '../pixel/Fish';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { focusCatMood } from './focusMood';
import { useFocus, useFocusNow } from './FocusProvider';

type Shown = 'idle' | 'focus' | 'paused' | 'short-break' | 'long-break';

const PHASE_LABEL: Record<Shown, MessageKey> = {
  idle: 'focus.phaseIdle',
  focus: 'focus.phaseFocus',
  paused: 'focus.phasePaused',
  'short-break': 'focus.phaseShort',
  'long-break': 'focus.phaseLong',
};

/** The pomodoro clock (SPEC §6): the cat, a big countdown, the cycle and the controls. */
export function FocusTimerCard() {
  const { timer, settings, celebrating, start, pause, resume, abandon, endBreak } = useFocus();
  const now = useFocusNow();
  const today = useToday();
  const { t, fmt } = useI18n();
  const [confirming, setConfirming] = useState(false);
  if (!settings) return null;

  const run = timer.run;
  const shown: Shown = !run ? 'idle' : run.phase === 'focus' ? (run.pausedAt !== null ? 'paused' : 'focus') : run.phase;
  const onBreak = shown === 'short-break' || shown === 'long-break';
  const remaining = run ? remainingMs(run, now) : settings.focusMinutes * MINUTE;
  const progress = run ? elapsedMs(run, now) / run.durationMs : 0;
  const cycle = cycleState(timer, settings, today);
  const total = settings.longBreakEvery;
  const nextBreak = {
    break: t(cycle.next === 'long-break' ? 'focus.longBreak' : 'focus.shortBreak'),
    minutes: cycle.next === 'long-break' ? settings.longBreakMinutes : settings.shortBreakMinutes,
  };
  const mood: CatMood = focusCatMood(timer, celebrating) ?? 'awake';

  let hint: string;
  if (shown === 'idle') hint = t('focus.hintIdle', nextBreak);
  else if (shown === 'focus') hint = t('focus.hintRunning', { time: fmt.clock(run!.endsAt), ...nextBreak });
  else if (shown === 'paused') hint = t('focus.hintPaused');
  else hint = t('focus.hintBreak', { time: fmt.clock(run!.endsAt) });

  const startButton = (
    <Button variant="primary" size="lg" onClick={start}>
      <Play size={18} />
      {t('focus.start')}
      <span className="sr-only">{t('focus.earnHint', { fish: FOCUS_FISH })}</span>
      <span aria-hidden className="flex items-center gap-1 rounded-md bg-black/15 px-1.5 py-0.5 text-[13px]">
        +{FOCUS_FISH} <Fish scale={1} />
      </span>
    </Button>
  );
  const abandonButton = (
    <Button variant="ghost" size="lg" onClick={() => setConfirming(true)}>
      {t('focus.abandon')}
    </Button>
  );

  const focusedMinutes = run ? Math.floor(elapsedMs(run, now) / MINUTE) : 0;

  return (
    <section aria-label={t('nav.focus')} className="relative overflow-hidden rounded-3xl border border-line bg-surface">
      <div className="flex flex-col items-center gap-5 px-5 pb-6 pt-5 sm:px-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-3 py-1 text-[13px] font-medium text-ink">
            <span
              aria-hidden
              className={`size-2 rounded-full ${shown === 'focus' ? 'bg-accent' : onBreak ? 'bg-clover' : 'bg-ink-3'}`}
            />
            {t(PHASE_LABEL[shown])}
          </span>
          <span className="flex items-center gap-2 text-[12px] text-ink-3">
            {t('focus.cycle', { done: cycle.done, total })}
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className={`size-2.5 rounded-full ${
                    i < cycle.done
                      ? 'bg-accent'
                      : i === cycle.done && run?.phase === 'focus'
                        ? 'border-2 border-accent'
                        : 'bg-surface-3'
                  }`}
                />
              ))}
            </span>
          </span>
        </div>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-8">
          <CatCompanion mood={mood} />
          <p role="timer" className="pixel pixel-72 tabular-nums text-ink">
            {formatClock(remaining)}
          </p>
        </div>

        <div
          role="progressbar"
          aria-label={t('focus.progressLabel')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-surface-3"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-1000 ease-linear motion-reduce:transition-none ${onBreak ? 'bg-clover' : 'bg-accent'}`}
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {shown === 'idle' ? startButton : null}
          {shown === 'focus' ? (
            <>
              <Button size="lg" onClick={pause}>
                <Pause size={18} />
                {t('focus.pause')}
              </Button>
              {abandonButton}
            </>
          ) : null}
          {shown === 'paused' ? (
            <>
              <Button variant="primary" size="lg" onClick={resume}>
                <Play size={18} />
                {t('focus.resume')}
              </Button>
              {abandonButton}
            </>
          ) : null}
          {onBreak ? (
            <>
              {startButton}
              <Button variant="ghost" size="lg" onClick={endBreak}>
                {t('focus.endBreak')}
              </Button>
            </>
          ) : null}
        </div>
        <p className="-mt-2 text-center text-[13px] text-ink-3">{hint}</p>
      </div>

      {confirming ? (
        <ConfirmDialog
          title={t('focus.abandonTitle')}
          body={focusedMinutes >= 1 ? t('focus.abandonBody', { minutes: focusedMinutes }) : t('focus.abandonBodyShort')}
          confirmLabel={t('focus.abandon')}
          cancelLabel={t('focus.keepGoing')}
          tone="danger"
          onConfirm={abandon}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </section>
  );
}
