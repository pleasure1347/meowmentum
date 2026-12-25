import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { playAmbient, stopAmbient, useAmbient } from '../../audio/ambient';
import { unlockAudio } from '../../audio/context';
import { getSoundSettings } from '../../audio/settings';
import { playSfx } from '../../audio/sfx';
import { useDb, useFocusSettings } from '../../db/DbContext';
import { recordFocusSession } from '../../db/focusRepo';
import {
  abandonFocus,
  advance,
  FOCUS_FISH,
  formatClock,
  idleTimer,
  parseFocusTimer,
  pauseRun,
  remainingMs,
  resumeRun,
  skipBreak,
  startFocus,
  stopsAmbient,
  type FocusEvent,
  type FocusSession,
  type FocusSettings,
  type FocusTimer,
} from '../../domain/focus';
import { useI18n } from '../../i18n';
import type { DateStr } from '../../lib/dates';
import { notify } from '../../lib/notify';
import { useToday } from '../../lib/today';
import { useReportError } from '../habit/useReportError';
import { useToast } from '../ui/Toast';
import { habitLabelNow } from '../../lib/privacy';
import { demoScoped } from '../../lib/demo';

/** The running timer lives on this device only (localStorage), so every tab sees it. */
// A demo tab keeps its own timer, so a real pomodoro never ends up in the demo database.
export const FOCUS_TIMER_KEY = demoScoped('purrsist.focusTimer');
/** How long the cat shows off its fish after a pomodoro. */
const CELEBRATE_MS = 6000;

function readTimer(today: DateStr): FocusTimer {
  try {
    const raw = localStorage.getItem(FOCUS_TIMER_KEY);
    return parseFocusTimer(raw ? JSON.parse(raw) : null, today);
  } catch {
    return idleTimer(today);
  }
}

function storeTimer(timer: FocusTimer) {
  try {
    localStorage.setItem(FOCUS_TIMER_KEY, JSON.stringify(timer));
  } catch {
    // Storage full or blocked: the timer still runs in this tab.
  }
}

/** Settle the timer in one tab at a time, so a finished pomodoro is handled (and announced) once. */
function withTimerLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? (locks.request(demoScoped('purrsist-focus-timer'), fn) as Promise<T>) : fn();
}

export interface FocusControls {
  timer: FocusTimer;
  /** `undefined` while the stored settings load; the buttons wait for them. */
  settings: FocusSettings | undefined;
  /** True for a few seconds after a pomodoro: the cat brings its fish. */
  celebrating: boolean;
  /** Start a focus; during a break this skips the rest of it. */
  start: () => void;
  /** Start a focus for a planner task: the session remembers it (its real time, SPEC §5c). */
  startForTask: (taskId: string) => void;
  pause: () => void;
  resume: () => void;
  abandon: () => void;
  endBreak: () => void;
}

const FocusContext = createContext<FocusControls | null>(null);
/** The time, ticking each second while a phase runs. Only countdowns read it, so pages don't re-render every second. */
const FocusNowContext = createContext<number>(0);

type Change = (timer: FocusTimer, at: number, settings: FocusSettings, today: DateStr) => { timer: FocusTimer; session?: FocusSession | null };

/**
 * The pomodoro clock (SPEC §6), kept above the pages so it runs on every
 * screen. It is timed by end timestamps: whenever the page wakes up it
 * settles whatever ended meanwhile, at the time it ended.
 */
export function FocusProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const today = useToday();
  const settings = useFocusSettings();
  const { t } = useI18n();
  const toast = useToast();
  const reportError = useReportError();
  const ambient = useAmbient();

  const [timer, setTimer] = useState<FocusTimer>(() => readTimer(today));
  const [now, setNow] = useState(() => Date.now());
  const [celebrating, setCelebrating] = useState(false);

  // Async work reads the latest values through a ref.
  const latest = useRef({ settings, today, t, toast, timer, ambientPlaying: ambient.playing !== null });
  useEffect(() => {
    latest.current = { settings, today, t, toast, timer, ambientPlaying: ambient.playing !== null };
  });

  /** Tell the user what ended: a toast for each, one sound and one notification for the batch. */
  const announce = useCallback(
    async (events: FocusEvent[]) => {
      const { t, toast, settings, today } = latest.current;
      if (!settings) return;
      let sound: 'focusDone' | 'breakDone' | null = null;
      let last: { title: string; body: string; tag: string } | null = null;
      for (const event of events) {
        if (event.type === 'focus-done') {
          const result = await recordFocusSession(db, event.session, today);
          // Another tab already finished this pomodoro.
          if (!result.recorded) continue;
          sound = 'focusDone';
          setCelebrating(true);
          toast({ message: t('focus.doneToast', { fish: FOCUS_FISH }) });
          for (const habit of result.habitsChecked) toast({ message: t('focus.goalReached', { name: habitLabelNow(habit) }) });
          const long = event.next === 'long-break';
          last = {
            title: t('focus.doneTitle'),
            body: t('focus.doneBody', {
              fish: FOCUS_FISH,
              minutes: long ? settings.longBreakMinutes : settings.shortBreakMinutes,
              break: t(long ? 'focus.longBreak' : 'focus.shortBreak'),
            }),
            tag: event.session.id,
          };
        } else {
          sound ??= 'breakDone';
          toast({ message: t('focus.breakOverToast') });
          last = { title: t('focus.breakOverTitle'), body: t('focus.breakOverBody'), tag: `break-${Date.now()}` };
        }
      }
      if (sound) playSfx(sound);
      if (last) notify(last.title, last.body, last.tag);
    },
    [db],
  );

  /** Re-read the stored timer and settle whatever has ended. */
  const settle = useCallback(async () => {
    const { settings, today } = latest.current;
    if (!settings) return;
    await withTimerLock(async () => {
      const at = Date.now();
      const { timer: next, events } = advance(readTimer(today), settings, at);
      if (events.length > 0) storeTimer(next);
      setTimer(next);
      setNow(at);
      if (events.length > 0) await announce(events);
    });
  }, [announce]);

  /** Apply a user action on top of the settled timer. */
  const act = useCallback(
    async (change: Change) => {
      const { settings, today } = latest.current;
      if (!settings) return;
      await withTimerLock(async () => {
        const at = Date.now();
        const settled = advance(readTimer(today), settings, at);
        if (settled.events.length > 0) await announce(settled.events);
        const result = change(settled.timer, at, settings, today);
        storeTimer(result.timer);
        setTimer(result.timer);
        setNow(at);
        if (result.session) await recordFocusSession(db, result.session, today);
      });
    },
    [announce, db],
  );

  // Catch up once the settings are known (a reload, or the app reopened later).
  const ready = settings !== undefined;
  useEffect(() => {
    if (ready) settle().catch(reportError);
  }, [ready, settle, reportError]);

  const endsAt = timer.run && timer.run.pausedAt === null ? timer.run.endsAt : null;

  // The end of the running phase: one timeout at the end time. It is not a
  // chain of timers like the ticking below, so background tabs delay it less.
  useEffect(() => {
    if (endsAt === null) return;
    const id = setTimeout(() => settle().catch(reportError), Math.max(0, endsAt - Date.now()) + 50);
    return () => clearTimeout(id);
  }, [endsAt, settle, reportError]);

  // The countdown: tick just after each whole second left.
  useEffect(() => {
    if (endsAt === null) return;
    let id: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      const left = endsAt - at;
      if (left > 0) id = setTimeout(tick, (left % 1000 || 1000) + 15);
    };
    tick();
    return () => clearTimeout(id);
  }, [endsAt]);

  // A sleeping laptop or a backgrounded phone stops timers: settle on wake-up.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState === 'visible') settle().catch(reportError);
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, [settle, reportError]);

  // Another tab started, paused or finished something.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== FOCUS_TIMER_KEY) return;
      setTimer(readTimer(latest.current.today));
      setNow(Date.now());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // With the setting on (SPEC §6): pausing or giving up a focus stops the ambient
  // sound, here or in another tab; a focus that runs out keeps it through the break.
  const autoAmbient = settings?.autoAmbient ?? false;
  const prevTimer = useRef(timer);
  useEffect(() => {
    if (autoAmbient && stopsAmbient(prevTimer.current, timer, Date.now())) stopAmbient();
    prevTimer.current = timer;
  }, [timer, autoAmbient]);

  useEffect(() => {
    if (!celebrating) return;
    const id = setTimeout(() => setCelebrating(false), CELEBRATE_MS);
    return () => clearTimeout(id);
  }, [celebrating]);

  // The countdown in the tab title (SPEC §6).
  useEffect(() => {
    const base = t('app.name');
    const run = timer.run;
    if (!run) {
      document.title = base;
      return;
    }
    const label = run.pausedAt !== null ? t('focus.titlePaused') : t(run.phase === 'focus' ? 'focus.titleFocus' : 'focus.titleBreak');
    document.title = `${formatClock(remainingMs(run, now))} ${label} · ${base}`;
  }, [timer, now, t]);

  const controls = useMemo<FocusControls>(() => {
    /** Play the chosen ambient sound with the focus, unless something already plays. Call from a click. */
    const startAmbient = () => {
      const { settings, ambientPlaying } = latest.current;
      if (settings?.autoAmbient && !ambientPlaying) void playAmbient(getSoundSettings().ambient);
    };
    const beginFocus = (taskId: string | null) => {
      if (!latest.current.settings) return;
      // Still inside the click: wake the audio before anything async.
      void unlockAudio();
      startAmbient();
      playSfx('focusStart');
      setCelebrating(false);
      act((timer, at, settings, today) => ({ timer: startFocus(timer, settings, at, today, crypto.randomUUID(), taskId) })).catch(reportError);
    };
    return {
      timer,
      settings,
      celebrating,
      start: () => beginFocus(null),
      startForTask: (taskId: string) => beginFocus(taskId),
      pause: () => {
        act((timer, at) => ({ timer: pauseRun(timer, at) })).catch(reportError);
      },
      resume: () => {
        void unlockAudio();
        if (latest.current.timer.run?.phase === 'focus') startAmbient();
        act((timer, at) => ({ timer: resumeRun(timer, at) })).catch(reportError);
      },
      abandon: () => {
        act((timer, at) => {
          // It may have finished meanwhile (another tab, or the end time passed under the dialog).
          if (timer.run?.phase !== 'focus') return { timer };
          const result = abandonFocus(timer, at);
          const { toast, t } = latest.current;
          toast({ message: t(result.session ? 'focus.abandonedToast' : 'focus.cancelledToast') });
          return result;
        }).catch(reportError);
      },
      endBreak: () => {
        act((timer) => ({ timer: skipBreak(timer) })).catch(reportError);
      },
    };
  }, [timer, settings, celebrating, act, reportError]);

  return (
    <FocusContext value={controls}>
      <FocusNowContext value={now}>{children}</FocusNowContext>
    </FocusContext>
  );
}

export function useFocus(): FocusControls {
  const value = useContext(FocusContext);
  if (!value) throw new Error('useFocus must be used inside <FocusProvider>');
  return value;
}

/** The current time for countdowns: ticks each second while a phase runs. */
export function useFocusNow(): number {
  return useContext(FocusNowContext);
}
