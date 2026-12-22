import { describe, expect, it } from 'vitest';
import {
  IDLE_TIMER,
  ROOM_BREAK_MS,
  ROOM_FOCUS_MS,
  advanceRoom,
  applyRoomAction,
  fishEarners,
  localDayStart,
  roomFish,
  roomRemainingMs,
} from './focusRoom';

const T0 = Date.UTC(2026, 11, 17, 8, 0);
const MIN = 60_000;

describe('room timer', () => {
  it('runs focus → break → idle, keeping the end time across a pause', () => {
    let timer = applyRoomAction(IDLE_TIMER, 'start', T0, 'Ann');
    expect(timer).toMatchObject({ phase: 'focus', endsAt: T0 + ROOM_FOCUS_MS, focusStartedAt: T0, by: 'Ann' });

    timer = applyRoomAction(timer, 'pause', T0 + 10 * MIN, 'Bo');
    expect(timer).toMatchObject({ phase: 'paused', endsAt: null, remainingMs: 15 * MIN, by: 'Bo' });
    expect(roomRemainingMs(timer, T0 + 99 * MIN)).toBe(15 * MIN);

    timer = applyRoomAction(timer, 'resume', T0 + 20 * MIN, 'Ann');
    expect(timer.endsAt).toBe(T0 + 35 * MIN);
    expect(advanceRoom(timer, T0 + 34 * MIN).completed).toBeNull();

    const done = advanceRoom(timer, T0 + 35 * MIN);
    expect(done.completed).toEqual({ startedAt: T0, endedAt: T0 + 35 * MIN });
    expect(done.timer).toMatchObject({ phase: 'break', endsAt: T0 + 35 * MIN + ROOM_BREAK_MS });

    expect(advanceRoom(done.timer, T0 + 40 * MIN).timer).toEqual(IDLE_TIMER);
  });

  it('ignores presses that do not fit the phase', () => {
    expect(applyRoomAction(IDLE_TIMER, 'pause', T0, 'Ann')).toBe(IDLE_TIMER);
    expect(applyRoomAction(IDLE_TIMER, 'resume', T0, 'Ann')).toBe(IDLE_TIMER);
    expect(applyRoomAction(IDLE_TIMER, 'stop', T0, 'Ann')).toBe(IDLE_TIMER);
    const running = applyRoomAction(IDLE_TIMER, 'start', T0, 'Ann');
    expect(applyRoomAction(running, 'start', T0 + MIN, 'Bo')).toBe(running);
  });

  it('can skip a break, and stopping drops the pomodoro without completing it', () => {
    const brk = advanceRoom(applyRoomAction(IDLE_TIMER, 'start', T0, 'Ann'), T0 + ROOM_FOCUS_MS).timer;
    expect(applyRoomAction(brk, 'start', T0 + 26 * MIN, 'Bo')).toMatchObject({ phase: 'focus', focusStartedAt: T0 + 26 * MIN });
    const stopped = applyRoomAction(applyRoomAction(IDLE_TIMER, 'start', T0, 'Ann'), 'stop', T0 + MIN, 'Bo');
    expect(stopped).toEqual({ ...IDLE_TIMER, by: 'Bo' });
    expect(advanceRoom(stopped, T0 + 99 * MIN).completed).toBeNull();
  });

  it('shows a full pomodoro while idle', () => {
    expect(roomRemainingMs(IDLE_TIMER, T0)).toBe(ROOM_FOCUS_MS);
  });
});

describe('fish earners', () => {
  const completed = { startedAt: T0, endedAt: T0 + ROOM_FOCUS_MS };

  it('pays everyone there at the end who stayed at least half the pomodoro', () => {
    const seenAt = { ann: T0 - 5 * MIN, bo: T0 + 12 * MIN, cy: T0 + 13 * MIN, dee: T0 };
    // dee left before the end; cy came 13 min in (only 12 min of 25).
    expect(fishEarners(['ann', 'bo', 'cy', 'bo'], seenAt, completed)).toEqual(['ann', 'bo']);
  });

  it('pays no one never seen during the pomodoro', () => {
    expect(fishEarners(['ghost'], {}, completed)).toEqual([]);
  });

  it('derives fish from pomodoros', () => {
    expect(roomFish(4)).toBe(12);
  });
});

describe('localDayStart', () => {
  it('finds local midnight for any UTC offset', () => {
    // 08:00 UTC is 16:00 in Kuala Lumpur (UTC+8, offset -480): its day began 16:00 UTC the day before.
    expect(localDayStart(T0, -480)).toBe(Date.UTC(2026, 11, 16, 16, 0));
    // 08:00 UTC is 03:00 in New York (UTC-5, offset 300): its day began 05:00 UTC.
    expect(localDayStart(T0, 300)).toBe(Date.UTC(2026, 11, 17, 5, 0));
    expect(localDayStart(T0, 0)).toBe(Date.UTC(2026, 11, 17));
  });
});
