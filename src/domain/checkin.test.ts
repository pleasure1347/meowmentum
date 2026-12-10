import { describe, expect, it } from 'vitest';
import { checkInReward, checkInStreak, cloverChance, missedGap, streakDayFor } from './checkin';
import { buyCardBlock, computeWallet } from './economy';

const set = (...days: string[]) => new Set(days);
const TODAY = '2026-12-09';

describe('checkInReward', () => {
  it('pays 10 on ordinary days', () => {
    expect([1, 2, 6, 8, 13, 29, 31].map(checkInReward)).toEqual([10, 10, 10, 10, 10, 10, 10]);
  });
  it('pays 30 instead of 10 on every 7th day', () => {
    expect([7, 14, 21, 28, 35].map(checkInReward)).toEqual([30, 30, 30, 30, 30]);
  });
  it('pays 100 on every 30th day, even when it is also a 7th day', () => {
    expect([30, 60, 90, 210].map(checkInReward)).toEqual([100, 100, 100, 100]);
  });
});

describe('cloverChance', () => {
  it('starts at 5% and grows 0.5% a day', () => {
    expect(cloverChance(1)).toBe(0.05);
    expect(cloverChance(2)).toBe(0.055);
    expect(cloverChance(11)).toBe(0.1);
  });
  it('caps at 20% from day 31', () => {
    expect(cloverChance(30)).toBe(0.195);
    expect(cloverChance(31)).toBe(0.2);
    expect(cloverChance(400)).toBe(0.2);
  });
});

describe('checkInStreak', () => {
  it('counts the run ending today', () => {
    expect(checkInStreak(set('2026-12-07', '2026-12-08', '2026-12-09'), TODAY)).toBe(3);
  });
  it('keeps yesterday’s run while today is still open', () => {
    expect(checkInStreak(set('2026-12-07', '2026-12-08'), TODAY)).toBe(2);
  });
  it('is 0 after a missed day', () => {
    expect(checkInStreak(set('2026-12-06', '2026-12-07'), TODAY)).toBe(0);
  });
  it('crosses month and year boundaries', () => {
    expect(checkInStreak(set('2025-12-31', '2026-01-01'), '2026-01-01')).toBe(2);
  });
});

describe('streakDayFor', () => {
  it('is 1 + the run ending yesterday', () => {
    expect(streakDayFor(set(), TODAY)).toBe(1);
    expect(streakDayFor(set('2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'), TODAY)).toBe(8);
  });
});

describe('missedGap', () => {
  it('finds the days between the last check-in and today', () => {
    expect(missedGap(set('2026-12-06'), TODAY)).toEqual(['2026-12-07', '2026-12-08']);
  });
  it('finds the gap before today’s run once today is checked in', () => {
    expect(missedGap(set('2026-12-07', '2026-12-09'), TODAY)).toEqual(['2026-12-08']);
  });
  it('is empty with no gap or no earlier check-in', () => {
    expect(missedGap(set('2026-12-08'), TODAY)).toEqual([]);
    expect(missedGap(set('2026-12-08', '2026-12-09'), TODAY)).toEqual([]);
    expect(missedGap(set('2026-12-09'), TODAY)).toEqual([]);
    expect(missedGap(set(), TODAY)).toEqual([]);
  });
});

describe('computeWallet', () => {
  const live = { deletedAt: null };
  it('sums check-ins, habit completions and the ledger', () => {
    const wallet = computeWallet({
      checkIns: [
        { fish: 10, clover: false, ...live },
        { fish: 30, clover: true, ...live },
        { fish: 0, clover: false, ...live },
      ],
      completions: Array.from({ length: 4 }, () => ({ source: 'on-time' as const, auto: false, ...live })),
      ledger: [
        { fish: -60, clovers: 0, cards: 1, ...live },
        { fish: 0, clovers: 0, cards: -1, ...live },
      ],
      sleeps: [],
      focusSessions: [],
      milestones: [],
    });
    expect(wallet).toEqual({ fish: 10 + 30 + 8 - 60, clovers: 1, cards: 0 });
  });
  it('ignores tombstones and may go negative', () => {
    const wallet = computeWallet({
      checkIns: [{ fish: 10, clover: true, deletedAt: 5 }],
      completions: [],
      ledger: [{ fish: -60, clovers: 0, cards: 1, deletedAt: null }],
      sleeps: [],
      focusSessions: [],
      milestones: [],
    });
    expect(wallet).toEqual({ fish: -60, clovers: 0, cards: 1 });
  });
  it('pays +2 only for last night’s sleep record', () => {
    const wallet = computeWallet({
      checkIns: [],
      completions: [],
      ledger: [],
      sleeps: [
        { source: 'on-time', ...live },
        { source: 'backfill', ...live },
        { source: 'on-time', deletedAt: 9 },
      ],
      focusSessions: [],
      milestones: [],
    });
    expect(wallet.fish).toBe(2);
  });
  it('pays for every check mark except free automatic ones on older nights', () => {
    const wallet = computeWallet({
      checkIns: [],
      completions: [
        // A backfill paid for with a card still earns.
        { source: 'backfill', auto: false, ...live },
        // The early-night habit's mark for last night earns.
        { source: 'next-day', auto: true, ...live },
        // Its free marks on older nights don't (2026-12-09 user decision).
        { source: 'backfill', auto: true, ...live },
        { source: 'on-time', auto: false, deletedAt: 3 },
      ],
      ledger: [],
      sleeps: [],
      focusSessions: [],
      milestones: [],
    });
    expect(wallet.fish).toBe(4);
  });
  it('pays +3 per finished pomodoro and nothing for giving up', () => {
    const wallet = computeWallet({
      checkIns: [],
      completions: [],
      ledger: [],
      sleeps: [],
      focusSessions: [
        { status: 'completed', ...live },
        { status: 'completed', ...live },
        { status: 'abandoned', ...live },
        { status: 'completed', deletedAt: 4 },
      ],
      milestones: [],
    });
    expect(wallet.fish).toBe(6);
  });
});

describe('buyCardBlock', () => {
  it('needs 60 fish and fewer than 3 cards', () => {
    expect(buyCardBlock({ fish: 60, clovers: 0, cards: 2 })).toBeNull();
    expect(buyCardBlock({ fish: 59, clovers: 0, cards: 0 })).toBe('not-enough-fish');
    expect(buyCardBlock({ fish: 500, clovers: 0, cards: 3 })).toBe('max-cards');
  });
});
