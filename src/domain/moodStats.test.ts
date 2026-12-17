import { describe, expect, it } from 'vitest';
import type { MoodLevel, MoodTag } from './journal';
import { averageMood, countMoods, entriesInRange, moodSeries, moodSplit, tagStats } from './moodStats';

const e = (date: string, mood: MoodLevel | null, tags: MoodTag[] = []) => ({ date, mood, tags });
const TODAY = '2026-12-17';

describe('mood stats', () => {
  const entries = [
    e('2026-12-17', 5, ['happy']),
    e('2026-12-15', 2, ['tired', 'stressed']),
    e('2026-12-14', null, ['tired']),
    e('2026-11-01', 4, ['tired']),
  ];

  it('picks the last N days, today included', () => {
    expect(entriesInRange(entries, 30, TODAY).map((x) => x.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-17']);
    expect(entriesInRange(entries, 'all', TODAY)).toHaveLength(4);
  });

  it('makes one point a day with gaps', () => {
    expect(moodSeries(entries, '2026-12-14', '2026-12-17').map((p) => p.mood)).toEqual([null, 2, null, 5]);
  });

  it('averages and counts moods, skipping days without one', () => {
    expect(averageMood(entries)).toBeCloseTo(11 / 3);
    expect(averageMood([])).toBeNull();
    expect(countMoods(entries)).toEqual([0, 1, 0, 1, 1]);
  });

  it('ranks feelings by how often they came up, with their average mood', () => {
    expect(tagStats(entries)).toEqual([
      { tag: 'tired', count: 3, average: 3 },
      { tag: 'happy', count: 1, average: 5 },
      { tag: 'stressed', count: 1, average: 2 },
    ]);
  });

  it('compares the mood on yes / no days once both have 3 days', () => {
    const days = [e('d1', 5), e('d2', 4), e('d3', 5), e('d4', 2), e('d5', 3), e('d6', 3), e('d7', 1)];
    const yes = new Set(['d1', 'd2', 'd3']);
    const split = moodSplit(days, (d) => (d === 'd7' ? null : yes.has(d)));
    expect(split?.yes).toEqual({ average: 14 / 3, days: 3 });
    expect(split?.no).toEqual({ average: 8 / 3, days: 3 });
    expect(split?.difference).toBeCloseTo(2);
    expect(moodSplit(days.slice(0, 5), (d) => yes.has(d))).toBeNull();
  });
});
