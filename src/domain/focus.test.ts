import { describe, expect, it } from 'vitest';
import {
  abandonFocus,
  advance,
  cycleState,
  DEFAULT_FOCUS_SETTINGS,
  elapsedMs,
  focusByDay,
  focusByHour,
  focusByWeek,
  focusRangeDays,
  formatClock,
  idleTimer,
  isFocusSettings,
  parseFocusSettings,
  parseFocusTimer,
  pauseRun,
  pomodorosOn,
  remainingMs,
  resumeRun,
  skipBreak,
  startFocus,
  stopsAmbient,
  summarizeFocus,
  type FocusSession,
  type FocusTimer,
} from './focus';

const TODAY = '2026-12-09';
const MIN = 60_000;
/** Local time on a December 2026 day, so tests pass in any time zone. */
const at = (h: number, m = 0, day = 9) => new Date(2026, 11, day, h, m).getTime();
const S = DEFAULT_FOCUS_SETTINGS;

function focusing(start = at(9), timer: FocusTimer = idleTimer(TODAY)): FocusTimer {
  return startFocus(timer, S, start, TODAY, 'p1');
}

function session(date: string, startH: number, startM: number, minutes: number, extra: Partial<FocusSession> = {}): FocusSession {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const startedAt = new Date(y, mo - 1, d, startH, startM).getTime();
  return {
    id: `${date}-${startH}-${startM}`,
    date,
    startedAt,
    endedAt: startedAt + minutes * MIN,
    durationMs: minutes * MIN,
    focusedMs: minutes * MIN,
    status: 'completed',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...extra,
  };
}

describe('focus settings', () => {
  it('falls back field by field', () => {
    expect(parseFocusSettings(undefined)).toEqual(DEFAULT_FOCUS_SETTINGS);
    expect(parseFocusSettings({ focusMinutes: 50, shortBreakMinutes: 0, longBreakEvery: 3.5, autoAmbient: false })).toEqual({
      focusMinutes: 50,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakEvery: 4,
      autoAmbient: false,
    });
    expect(parseFocusSettings({ focusMinutes: 91, longBreakMinutes: 4 })).toEqual(DEFAULT_FOCUS_SETTINGS);
  });
  it('validates a whole settings object before it is saved', () => {
    expect(isFocusSettings(DEFAULT_FOCUS_SETTINGS)).toBe(true);
    expect(isFocusSettings({ ...DEFAULT_FOCUS_SETTINGS, longBreakEvery: 1 })).toBe(false);
  });
});

describe('the timer', () => {
  it('runs a focus by its end time', () => {
    const timer = focusing();
    expect(timer.run).toMatchObject({ id: 'p1', phase: 'focus', startedAt: at(9), endsAt: at(9, 25), pausedAt: null });
    expect(remainingMs(timer.run!, at(9, 10))).toBe(15 * MIN);
    expect(remainingMs(timer.run!, at(10))).toBe(0);
    // Starting again while focusing changes nothing.
    expect(startFocus(timer, S, at(9, 5), TODAY, 'p2')).toBe(timer);
  });

  it('freezes while paused and shifts the end by the pause', () => {
    const paused = pauseRun(focusing(), at(9, 10));
    expect(remainingMs(paused.run!, at(9, 40))).toBe(15 * MIN);
    // A paused focus never ends, however late it gets.
    expect(advance(paused, S, at(12)).events).toEqual([]);
    expect(pauseRun(paused, at(9, 20))).toBe(paused);
    const resumed = resumeRun(paused, at(9, 30));
    expect(resumed.run).toMatchObject({ endsAt: at(9, 45), pausedAt: null, pausedMs: 20 * MIN });
    expect(resumeRun(resumed, at(9, 31))).toBe(resumed);
  });

  it('counts elapsed time without the pauses, up to the phase length', () => {
    const paused = pauseRun(focusing(), at(9, 10));
    expect(elapsedMs(paused.run!, at(9, 40))).toBe(10 * MIN);
    const resumed = resumeRun(paused, at(9, 30));
    expect(elapsedMs(resumed.run!, at(9, 35))).toBe(15 * MIN);
    expect(elapsedMs(resumed.run!, at(11))).toBe(25 * MIN);
  });

  it('finishes a focus at its end time and starts the short break from there', () => {
    const timer = focusing();
    expect(advance(timer, S, at(9, 24)).events).toEqual([]);
    const { timer: next, events } = advance(timer, S, at(9, 26));
    expect(events).toEqual([
      {
        type: 'focus-done',
        next: 'short-break',
        session: {
          id: 'p1',
          date: TODAY,
          startedAt: at(9),
          endedAt: at(9, 25),
          durationMs: 25 * MIN,
          focusedMs: 25 * MIN,
          status: 'completed',
          taskId: null,
          createdAt: at(9, 26),
          updatedAt: at(9, 26),
          deletedAt: null,
        },
      },
    ]);
    expect(next.cycleDone).toBe(1);
    expect(next.run).toMatchObject({ phase: 'short-break', startedAt: at(9, 25), endsAt: at(9, 30) });
  });

  it('a focus started for a planner task records the task on its session, finished or given up', () => {
    const run = startFocus(idleTimer(TODAY), S, at(9), TODAY, 'p2', 'task-1');
    expect(advance(run, S, at(9, 26)).events[0]).toMatchObject({ session: { id: 'p2', taskId: 'task-1' } });
    expect(abandonFocus(run, at(9, 10)).session?.taskId).toBe('task-1');
    expect(parseFocusTimer(JSON.parse(JSON.stringify(run)), TODAY).run?.taskId).toBe('task-1');
  });

  it('catches up on a focus and its break after a long absence', () => {
    const { timer, events } = advance(focusing(), S, at(13));
    expect(events.map((e) => e.type)).toEqual(['focus-done', 'break-done']);
    expect(timer).toEqual({ run: null, cycleDone: 1, cycleDate: TODAY });
  });

  it('takes a long break after every fourth pomodoro, which closes the cycle', () => {
    let timer = idleTimer(TODAY);
    for (let i = 0; i < 4; i++) {
      timer = startFocus(timer, S, at(9 + i), TODAY, `p${i}`);
      // The card says which break this pomodoro leads to.
      expect(cycleState(timer, S, TODAY)).toEqual({ done: i, next: i === 3 ? 'long-break' : 'short-break' });
      const result = advance(timer, S, at(9 + i, 26));
      timer = result.timer;
      expect(result.events[0]).toMatchObject({ next: i === 3 ? 'long-break' : 'short-break' });
      if (i < 3) timer = skipBreak(timer);
    }
    expect(timer.run).toMatchObject({ phase: 'long-break', endsAt: at(12, 40) });
    expect(timer.cycleDone).toBe(4);
    // During the long break every dot is full, and the next pomodoro opens a new cycle.
    expect(cycleState(timer, S, TODAY)).toEqual({ done: 4, next: 'short-break' });
    expect(advance(timer, S, at(12, 41)).timer).toEqual({ run: null, cycleDone: 0, cycleDate: TODAY });
    // Skipping the long break (or starting a focus during it) also starts a new cycle.
    expect(skipBreak(timer).cycleDone).toBe(0);
    expect(startFocus(timer, S, at(12, 30), TODAY, 'p5').cycleDone).toBe(0);
  });

  it('keeps the cycle through short breaks and restarts it on a new day', () => {
    const inBreak = advance(focusing(), S, at(9, 26)).timer;
    expect(startFocus(inBreak, S, at(9, 27), TODAY, 'p2')).toMatchObject({ cycleDone: 1, run: { phase: 'focus', id: 'p2' } });
    const idle = skipBreak(inBreak);
    expect(idle).toEqual({ run: null, cycleDone: 1, cycleDate: TODAY });
    expect(cycleState(idle, S, TODAY)).toEqual({ done: 1, next: 'short-break' });
    expect(cycleState(idle, S, '2026-12-10')).toEqual({ done: 0, next: 'short-break' });
    // Lowering the setting below the pomodoros done means the next start opens a new cycle.
    const full = { ...idle, cycleDone: 3 };
    expect(cycleState(full, { ...S, longBreakEvery: 2 }, TODAY)).toEqual({ done: 0, next: 'short-break' });
    expect(cycleState(full, S, TODAY)).toEqual({ done: 3, next: 'long-break' });
    expect(startFocus(idle, S, at(9, 0, 10), '2026-12-10', 'p3')).toMatchObject({ cycleDone: 0, cycleDate: '2026-12-10' });
  });

  it('counts a pomodoro that crosses midnight for the day it ends', () => {
    const late = startFocus(idleTimer(TODAY), S, at(23, 50), TODAY, 'late');
    const [done] = advance(late, S, at(0, 20, 10)).events;
    expect(done).toMatchObject({ type: 'focus-done', session: { date: '2026-12-10' } });
  });

  it('records a given-up focus as unfinished, pauses excluded, without fish', () => {
    const paused = pauseRun(focusing(), at(9, 10));
    const resumed = resumeRun(paused, at(9, 15));
    const { timer, session: s } = abandonFocus(resumed, at(9, 20));
    expect(timer.run).toBeNull();
    expect(timer.cycleDone).toBe(0);
    expect(s).toMatchObject({ id: 'p1', status: 'abandoned', focusedMs: 15 * MIN, endedAt: at(9, 20), date: TODAY });
    // Given up while paused: the focus stopped when the pause began.
    expect(abandonFocus(paused, at(11)).session).toMatchObject({ focusedMs: 10 * MIN });
  });

  it('only cancels a focus given up within the first minute', () => {
    const { timer, session: s } = abandonFocus(focusing(), at(9) + 40_000);
    expect(timer.run).toBeNull();
    expect(s).toBeNull();
  });

  it('gives up and skips only what fits the phase', () => {
    const idle = idleTimer(TODAY);
    expect(abandonFocus(idle, at(9)).timer).toBe(idle);
    const inBreak = advance(focusing(), S, at(9, 26)).timer;
    expect(abandonFocus(inBreak, at(9, 27)).timer).toBe(inBreak);
    const focus = focusing();
    expect(skipBreak(focus)).toBe(focus);
  });

  it('reads a stored timer and resets anything malformed', () => {
    const running = focusing();
    expect(parseFocusTimer(JSON.parse(JSON.stringify(running)), TODAY)).toEqual(running);
    expect(parseFocusTimer(null, TODAY)).toEqual(idleTimer(TODAY));
    expect(parseFocusTimer({ cycleDone: 2, cycleDate: TODAY, run: { phase: 'nap' } }, TODAY)).toEqual(idleTimer(TODAY));
    expect(parseFocusTimer({ cycleDone: 2, cycleDate: '2026-12-08', run: null }, TODAY)).toEqual({ run: null, cycleDone: 2, cycleDate: '2026-12-08' });
  });

  it('shows the countdown in whole seconds, rounded up', () => {
    expect(formatClock(25 * MIN)).toBe('25:00');
    expect(formatClock(25 * MIN - 1)).toBe('25:00');
    expect(formatClock(25 * MIN - 1000)).toBe('24:59');
    expect(formatClock(400)).toBe('00:01');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(90 * MIN)).toBe('90:00');
  });
});

describe('auto ambient', () => {
  it('stops when you pause or give up a running focus', () => {
    const timer = focusing();
    expect(stopsAmbient(timer, pauseRun(timer, at(9, 10)), at(9, 10))).toBe(true);
    expect(stopsAmbient(timer, abandonFocus(timer, at(9, 10)).timer, at(9, 10))).toBe(true);
  });

  it('keeps playing when a focus runs out, through the break and after it', () => {
    const timer = focusing();
    const onBreak = advance(timer, S, at(9, 26)).timer;
    expect(onBreak.run?.phase).toBe('short-break');
    expect(stopsAmbient(timer, onBreak, at(9, 26))).toBe(false);
    // Back after the break is over too: both phases settle at once.
    const idle = advance(timer, S, at(10)).timer;
    expect(idle.run).toBeNull();
    expect(stopsAmbient(timer, idle, at(10))).toBe(false);
    expect(stopsAmbient(onBreak, idle, at(10))).toBe(false);
    expect(stopsAmbient(onBreak, skipBreak(onBreak), at(9, 27))).toBe(false);
  });

  it('only reacts to leaving a running focus', () => {
    const paused = pauseRun(focusing(), at(9, 10));
    expect(stopsAmbient(paused, resumeRun(paused, at(9, 20)), at(9, 20))).toBe(false);
    expect(stopsAmbient(paused, abandonFocus(paused, at(9, 20)).timer, at(9, 20))).toBe(false);
    const timer = focusing();
    expect(stopsAmbient(timer, timer, at(9, 5))).toBe(false);
  });
});

describe('focus statistics', () => {
  const sessions = [
    session('2026-12-07', 9, 50, 25), // Monday; spans 9:50–10:15
    session('2026-12-08', 14, 0, 25),
    session('2026-12-08', 14, 30, 25),
    session('2026-12-09', 21, 0, 25),
    session('2026-12-09', 22, 0, 25, { status: 'abandoned', focusedMs: 10 * MIN }),
    session('2026-12-09', 23, 0, 25, { deletedAt: 5 }),
    session('2026-11-30', 8, 0, 50), // the Monday before
  ];

  it('counts finished pomodoros per day', () => {
    expect(pomodorosOn(sessions, '2026-12-08')).toBe(2);
    expect(pomodorosOn(sessions, TODAY)).toBe(1);
  });

  it('lists every day in the range, empty days included', () => {
    expect(focusByDay(sessions, '2026-12-06', TODAY)).toEqual([
      { date: '2026-12-06', minutes: 0, count: 0 },
      { date: '2026-12-07', minutes: 25, count: 1 },
      { date: '2026-12-08', minutes: 50, count: 2 },
      { date: '2026-12-09', minutes: 25, count: 1 },
    ]);
  });

  it('sums Monday-first weeks, counting only days in the range', () => {
    expect(focusByWeek(sessions, '2026-12-01', TODAY)).toEqual([
      { week: '2026-11-30', minutes: 0, count: 0 },
      { week: '2026-12-07', minutes: 100, count: 4 },
    ]);
  });

  it('splits focus across the hours it spans', () => {
    const hours = focusByHour(sessions, '2026-12-07', TODAY);
    expect(hours[9]).toBeCloseTo(10);
    expect(hours[10]).toBeCloseTo(15);
    expect(hours[14]).toBeCloseTo(50);
    expect(hours[22]).toBe(0);
    expect(hours.reduce((a, b) => a + b, 0)).toBeCloseTo(100);
  });

  it('summarizes a range', () => {
    expect(summarizeFocus(sessions, '2026-12-07', TODAY)).toEqual({
      minutes: 100,
      pomodoros: 4,
      abandoned: 1,
      activeDays: 3,
      topHour: 14,
    });
    expect(summarizeFocus([], '2026-12-07', TODAY).topHour).toBeNull();
  });

  it('turns a range into days ending today', () => {
    expect(focusRangeDays(sessions, 7, TODAY)).toEqual({ from: '2026-12-03', to: TODAY });
    expect(focusRangeDays(sessions, 'all', TODAY)).toEqual({ from: '2026-11-30', to: TODAY });
    expect(focusRangeDays([], 'all', TODAY)).toEqual({ from: TODAY, to: TODAY });
  });
});
