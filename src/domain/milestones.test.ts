import { describe, expect, it } from 'vitest';
import { addDays, eachDay } from '../lib/dates';
import { computeWallet } from './economy';
import {
  focusHours,
  focusReached,
  milestoneFish,
  milestoneId,
  nextTarget,
  FOCUS_HOUR_TARGETS,
  STREAK_TARGETS,
  trackProgress,
  reachedMilestones,
  streakReached,
  type MilestoneSources,
} from './milestones';

const live = { deletedAt: null };
const run = (from: string, days: number) => eachDay(from, addDays(from, days - 1));
const HOUR = 3_600_000;

describe('streakReached', () => {
  it('records the day a run first reaches each target', () => {
    const reached = streakReached(run('2026-01-01', 30), [7, 21, 30, 50]);
    expect([...reached]).toEqual([
      [7, '2026-01-07'],
      [21, '2026-01-21'],
      [30, '2026-01-30'],
    ]);
  });

  it('restarts the count after a gap and keeps the first time a target was reached', () => {
    const days = [...run('2026-01-01', 7), ...run('2026-02-01', 10)];
    expect([...streakReached(days, [7, 10])]).toEqual([
      [7, '2026-01-07'],
      [10, '2026-02-10'],
    ]);
  });

  it('ignores order and duplicates', () => {
    const days = [...run('2026-03-01', 7)].reverse();
    expect(streakReached([...days, '2026-03-03'], [7]).get(7)).toBe('2026-03-07');
  });

  it('crosses month and year ends', () => {
    expect(streakReached(run('2026-12-28', 7), [7]).get(7)).toBe('2027-01-03');
  });
});

describe('focus hours', () => {
  const session = (date: string, endedAt: number, minutes: number, status: 'completed' | 'abandoned' = 'completed', deletedAt: number | null = null) => ({
    date,
    endedAt,
    focusedMs: minutes * 60_000,
    status,
    deletedAt,
  });

  it('sums finished pomodoros only', () => {
    const sessions = [session('2026-01-01', 1, 30), session('2026-01-01', 2, 30, 'abandoned'), session('2026-01-02', 3, 90, 'completed', 5)];
    expect(focusHours(sessions)).toBe(0.5);
  });

  it('dates each hour target by the pomodoro that crossed it, in finishing order', () => {
    const sessions = [
      session('2026-01-03', 300, 6 * 60),
      session('2026-01-01', 100, 3 * 60),
      session('2026-01-02', 200, 1 * 60), // total 4h by now
      session('2026-01-04', 400, 60, 'abandoned'),
    ];
    // 3h → 4h → 10h: the 10h target is crossed on 01-03.
    expect([...focusReached(sessions, [4, 10, 50])]).toEqual([
      [4, '2026-01-02'],
      [10, '2026-01-03'],
    ]);
  });

  it('counts a target reached exactly', () => {
    expect(focusReached([session('2026-01-01', 1, 600)], [10]).get(10)).toBe('2026-01-01');
  });
});

describe('reachedMilestones', () => {
  const sources = (over: Partial<MilestoneSources> = {}): MilestoneSources => ({
    habits: [],
    completions: [],
    checkIns: [],
    focusSessions: [],
    ...over,
  });

  it('collects check-in, habit and focus milestones with their fish, oldest first', () => {
    const milestones = reachedMilestones(
      sources({
        habits: [{ id: 'h1', startDate: '2026-01-01', ...live }],
        completions: run('2026-01-01', 21).map((date) => ({ habitId: 'h1', date, ...live })),
        checkIns: run('2026-01-05', 7).map((date) => ({ date, ...live })),
        focusSessions: [{ date: '2026-01-02', endedAt: 1, focusedMs: 10 * HOUR, status: 'completed', ...live }],
      }),
    );
    expect(milestones.map((m) => [m.id, m.reachedOn, m.fish])).toEqual([
      ['focus:10', '2026-01-02', 20],
      ['habit:h1:7', '2026-01-07', 14],
      ['checkin:7', '2026-01-11', 14],
      ['habit:h1:21', '2026-01-21', 42],
    ]);
    expect(milestones[1]).toMatchObject({ kind: 'habit', target: 7, habitId: 'h1' });
  });

  it('lists the check-in column first on the same day', () => {
    const milestones = reachedMilestones(
      sources({
        habits: [{ id: 'h1', startDate: '2026-01-01', ...live }],
        completions: run('2026-01-01', 7).map((date) => ({ habitId: 'h1', date, ...live })),
        checkIns: run('2026-01-01', 7).map((date) => ({ date, ...live })),
      }),
    );
    expect(milestones.map((m) => m.id)).toEqual(['checkin:7', 'habit:h1:7']);
  });

  it('skips deleted habits, deleted marks, deleted check-ins and marks before the start', () => {
    const milestones = reachedMilestones(
      sources({
        habits: [
          { id: 'gone', startDate: '2026-01-01', deletedAt: 9 },
          { id: 'late', startDate: '2026-01-04', ...live },
          { id: 'holes', startDate: '2026-01-01', ...live },
        ],
        completions: [
          ...run('2026-01-01', 7).map((date) => ({ habitId: 'gone', date, ...live })),
          ...run('2026-01-01', 7).map((date) => ({ habitId: 'late', date, ...live })),
          ...run('2026-01-01', 7).map((date) => ({ habitId: 'holes', date, deletedAt: date === '2026-01-04' ? 5 : null })),
        ],
        checkIns: run('2026-01-01', 7).map((date) => ({ date, deletedAt: date === '2026-01-02' ? 1 : null })),
      }),
    );
    expect(milestones).toEqual([]);
  });

  it('pays every reached milestone into the wallet', () => {
    const milestones = reachedMilestones(sources({ checkIns: run('2026-01-01', 30).map((date) => ({ date, ...live })) }));
    expect(milestones.map((m) => m.id)).toEqual(['checkin:7', 'checkin:21', 'checkin:30']);
    const wallet = computeWallet({ checkIns: [], completions: [], ledger: [], sleeps: [], focusSessions: [], milestones });
    expect(wallet.fish).toBe(14 + 42 + 60);
  });
});

describe('milestone helpers', () => {
  it('pays two fish per day or hour', () => {
    expect(milestoneFish(7)).toBe(14);
    expect(milestoneFish(30)).toBe(60);
    expect(milestoneFish(500)).toBe(1000);
  });

  it('builds stable ids', () => {
    expect(milestoneId('checkin', 7)).toBe('checkin:7');
    expect(milestoneId('habit', 30, 'abc')).toBe('habit:abc:30');
    expect(milestoneId('focus', 10)).toBe('focus:10');
  });

  it('finds the smallest target not reached, even below a longer past run', () => {
    expect(nextTarget([7, 21, 30], new Set())).toBe(7);
    expect(nextTarget([7, 21, 30], new Set([7, 21]))).toBe(30);
    expect(nextTarget([7, 21, 30], new Set([7, 21, 30]))).toBeNull();
  });
});

describe('trackProgress', () => {
  const reached = (target: number, reachedOn = '2026-12-01') =>
    ({ id: `checkin:${target}`, kind: 'checkin', target, habitId: null, reachedOn, fish: milestoneFish(target) }) as const;

  it('lights reached targets and measures the way to the next one from now', () => {
    const progress = trackProgress(STREAK_TARGETS, [reached(7), reached(21)], 25);
    expect([...progress.reached.keys()]).toEqual([7, 21]);
    expect(progress.next).toBe(30);
    expect(progress.remaining).toBe(5);
  });

  it('counts from the current run, even when an older run went further', () => {
    // A 21-day run long ago; the streak now is 3 days.
    expect(trackProgress(STREAK_TARGETS, [reached(7), reached(21)], 3)).toMatchObject({ next: 30, remaining: 27 });
  });

  it('works in hours, and ends when every target is reached', () => {
    expect(trackProgress(FOCUS_HOUR_TARGETS, [], 3.5)).toMatchObject({ next: 10, remaining: 6.5 });
    const all = STREAK_TARGETS.map((n) => reached(n));
    expect(trackProgress(STREAK_TARGETS, all, 400)).toMatchObject({ next: null, remaining: null });
  });
});
