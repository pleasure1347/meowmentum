/**
 * The Discord focus room's shared pomodoro (SPEC §14, phase 13). One timer per
 * room, run by the server; anyone in the room may start, pause, resume or stop it.
 * Pure functions: the Cloudflare Durable Object and the Activity page both use them.
 */

export const ROOM_FOCUS_MS = 25 * 60_000;
export const ROOM_BREAK_MS = 5 * 60_000;
/** Fish for each person who sees a room pomodoro through (same as the app). */
export const ROOM_FISH = 3;
/** Share of a pomodoro someone must have been there for to earn its fish. */
export const ROOM_PRESENCE_SHARE = 0.5;

export interface RoomDurations {
  focusMs: number;
  breakMs: number;
}

export const ROOM_DURATIONS: RoomDurations = { focusMs: ROOM_FOCUS_MS, breakMs: ROOM_BREAK_MS };

export type RoomPhase = 'idle' | 'focus' | 'paused' | 'break';

export interface RoomTimer {
  phase: RoomPhase;
  /** When the running phase ends (focus or break); null when idle or paused. */
  endsAt: number | null;
  /** Time left when paused. */
  remainingMs: number | null;
  /** When the current pomodoro began (kept through pauses); null outside a pomodoro. */
  focusStartedAt: number | null;
  /** Who pressed the last button, to show in the room. */
  by: string | null;
}

export type RoomAction = 'start' | 'pause' | 'resume' | 'stop';

export const IDLE_TIMER: RoomTimer = { phase: 'idle', endsAt: null, remainingMs: null, focusStartedAt: null, by: null };

/** Applies a button press; presses that don't fit the phase change nothing. */
export function applyRoomAction(timer: RoomTimer, action: RoomAction, now: number, by: string, d = ROOM_DURATIONS): RoomTimer {
  switch (action) {
    case 'start':
      // From idle, or skipping the rest of a break.
      if (timer.phase !== 'idle' && timer.phase !== 'break') return timer;
      return { phase: 'focus', endsAt: now + d.focusMs, remainingMs: null, focusStartedAt: now, by };
    case 'pause':
      if (timer.phase !== 'focus' || timer.endsAt === null) return timer;
      return { ...timer, phase: 'paused', endsAt: null, remainingMs: Math.max(0, timer.endsAt - now), by };
    case 'resume':
      if (timer.phase !== 'paused' || timer.remainingMs === null) return timer;
      return { ...timer, phase: 'focus', endsAt: now + timer.remainingMs, remainingMs: null, by };
    case 'stop':
      if (timer.phase === 'idle') return timer;
      return { ...IDLE_TIMER, by };
  }
}

export interface RoomAdvance {
  timer: RoomTimer;
  /** A pomodoro just finished: when it started (to judge who stayed long enough). */
  completed: { startedAt: number; endedAt: number } | null;
}

/** Moves a running phase on once its time is up: focus → break → idle. */
export function advanceRoom(timer: RoomTimer, now: number, d = ROOM_DURATIONS): RoomAdvance {
  if (timer.endsAt === null || now < timer.endsAt) return { timer, completed: null };
  if (timer.phase === 'focus') {
    return {
      timer: { phase: 'break', endsAt: timer.endsAt + d.breakMs, remainingMs: null, focusStartedAt: null, by: null },
      completed: { startedAt: timer.focusStartedAt ?? timer.endsAt - d.focusMs, endedAt: timer.endsAt },
    };
  }
  if (timer.phase === 'break') return { timer: { ...IDLE_TIMER }, completed: null };
  return { timer, completed: null };
}

/** Milliseconds left in the current phase (what the countdown shows). */
export function roomRemainingMs(timer: RoomTimer, now: number, d = ROOM_DURATIONS): number {
  if (timer.phase === 'paused') return timer.remainingMs ?? 0;
  if (timer.endsAt === null) return timer.phase === 'idle' ? d.focusMs : 0;
  return Math.max(0, timer.endsAt - now);
}

/**
 * Who earns fish for a finished pomodoro: people still in the room at the end
 * who arrived (first seen during this pomodoro) early enough to be there for at
 * least half of it. `seenAt` maps user id → when they were first seen in it.
 */
export function fishEarners(
  connected: readonly string[],
  seenAt: Readonly<Record<string, number>>,
  completed: { startedAt: number; endedAt: number },
  d = ROOM_DURATIONS,
): string[] {
  const needed = d.focusMs * ROOM_PRESENCE_SHARE;
  const unique = [...new Set(connected)];
  return unique.filter((id) => {
    const arrived = Math.max(seenAt[id] ?? completed.endedAt, completed.startedAt);
    return completed.endedAt - arrived >= needed;
  });
}

/** Start of the local calendar day containing `now`, for a UTC offset in minutes (as `Date#getTimezoneOffset`). */
export function localDayStart(now: number, timezoneOffsetMin: number): number {
  const local = now - timezoneOffsetMin * 60_000;
  const dayStartLocal = local - (((local % 86_400_000) + 86_400_000) % 86_400_000);
  return dayStartLocal + timezoneOffsetMin * 60_000;
}

/** A person's room fish: derived from finished pomodoros, never stored. */
export const roomFish = (pomodoros: number) => pomodoros * ROOM_FISH;
