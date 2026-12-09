import { describe, expect, it } from 'vitest';
import {
  bedDate,
  debtSeries,
  DEFAULT_SLEEP_GOAL,
  durationHistogram,
  eveningOffset,
  fromMinutes,
  isEarlyBedtime,
  isTimeStr,
  lastNight,
  monthlyAverages,
  nightOf,
  offsetToTime,
  parseSleepGoal,
  recordsInRange,
  sleepMinutes,
  sleepFormDefaults,
  sleepHabitTarget,
  sleepSourceFor,
  summarizeSleep,
  validateSleep,
  weekdayAverages,
  type SleepInput,
  type SleepQuality,
  type SleepRecord,
} from './sleep';

const TODAY = '2026-12-10'; // a Thursday; last night is Wednesday 12-09

function rec(night: string, bedtime: string, wake: string, quality: SleepQuality = 3, deletedAt: number | null = null): SleepRecord {
  return { id: night, night, bedtime, wake, quality, note: '', source: 'backfill', createdAt: 0, updatedAt: 0, deletedAt };
}

describe('clock times', () => {
  it('accepts only 24-hour HH:MM', () => {
    expect(isTimeStr('00:30')).toBe(true);
    expect(isTimeStr('23:59')).toBe(true);
    for (const bad of ['24:00', '7:30', '12:60', '', null, 730]) expect(isTimeStr(bad)).toBe(false);
  });
  it('wraps minute counts around midnight', () => {
    expect(fromMinutes(0)).toBe('00:00');
    expect(fromMinutes(1440 + 75)).toBe('01:15');
    expect(fromMinutes(-30)).toBe('23:30');
  });
  it('counts evening offsets from 18:00 and converts them back', () => {
    expect(eveningOffset('18:00')).toBe(0);
    expect(eveningOffset('23:30')).toBe(330);
    expect(eveningOffset('00:30')).toBe(390);
    expect(eveningOffset('17:59')).toBe(1439);
    expect(offsetToTime(390)).toBe('00:30');
    expect(offsetToTime(780)).toBe('07:00');
  });
});

describe('which night a sleep belongs to (SPEC §2)', () => {
  it('puts bedtimes before 18:00 on the previous night', () => {
    expect(nightOf('2026-12-10', '00:40')).toBe('2026-12-09');
    expect(nightOf('2026-12-10', '06:00')).toBe('2026-12-09');
    expect(nightOf('2026-12-10', '17:59')).toBe('2026-12-09');
  });
  it('keeps bedtimes from 18:00 on the same date', () => {
    expect(nightOf('2026-12-09', '23:00')).toBe('2026-12-09');
    expect(nightOf('2026-12-10', '18:00')).toBe('2026-12-10');
  });
  it('finds the calendar date of falling asleep for a night', () => {
    expect(bedDate('2026-12-09', '00:40')).toBe('2026-12-10');
    expect(bedDate('2026-12-09', '23:00')).toBe('2026-12-09');
    expect(bedDate('2026-12-31', '01:00')).toBe('2027-01-01');
  });
});

describe('sleepMinutes', () => {
  it('crosses midnight', () => {
    expect(sleepMinutes('23:30', '07:00')).toBe(450);
    expect(sleepMinutes('00:20', '07:50')).toBe(450);
  });
  it('handles sleeping after sunrise', () => {
    expect(sleepMinutes('06:00', '14:00')).toBe(480);
  });
  it('is zero when the times match', () => {
    expect(sleepMinutes('22:00', '22:00')).toBe(0);
  });
});

describe('isEarlyBedtime (goal 00:30)', () => {
  it('counts the goal itself and anything before it in the evening', () => {
    for (const t of ['19:00', '23:50', '00:00', '00:30']) expect(isEarlyBedtime(t, '00:30')).toBe(true);
  });
  it('rejects later bedtimes, including the next afternoon', () => {
    for (const t of ['00:31', '05:00', '17:00']) expect(isEarlyBedtime(t, '00:30')).toBe(false);
  });
  it('works for goals before midnight', () => {
    expect(isEarlyBedtime('22:45', '23:00')).toBe(true);
    expect(isEarlyBedtime('23:15', '23:00')).toBe(false);
  });
});

describe('fish source', () => {
  it('only last night is on time', () => {
    expect(lastNight(TODAY)).toBe('2026-12-09');
    expect(sleepSourceFor('2026-12-09', TODAY)).toBe('on-time');
    expect(sleepSourceFor('2026-12-08', TODAY)).toBe('backfill');
  });
});

describe('sleepHabitTarget', () => {
  const habit = (id: string, createdAt: number, extra: { autoCheck?: 'sleep' | null; deletedAt?: number; archivedAt?: number } = {}) => ({
    id,
    createdAt,
    autoCheck: 'sleep' as 'sleep' | null,
    deletedAt: null as number | null,
    archivedAt: null as number | null,
    ...extra,
  });
  it('asks to create the habit when none was ever made', () => {
    expect(sleepHabitTarget([])).toBe('create');
    expect(sleepHabitTarget([habit('water', 1, { autoCheck: null })])).toBe('create');
  });
  it('picks the oldest live, unarchived one', () => {
    const target = sleepHabitTarget([habit('b', 5), habit('gone', 1, { deletedAt: 2 }), habit('a', 3)]);
    expect(target).toMatchObject({ id: 'a' });
  });
  it('marks nothing once the user deleted or archived it', () => {
    expect(sleepHabitTarget([habit('gone', 1, { deletedAt: 2 })])).toBeNull();
    expect(sleepHabitTarget([habit('resting', 1, { archivedAt: 2 })])).toBeNull();
  });
});

describe('validateSleep', () => {
  const good: SleepInput = { night: '2026-12-09', bedtime: '00:20', wake: '07:50', quality: 4, note: '' };
  const check = (patch: Partial<SleepInput>) => validateSleep({ ...good, ...patch }, TODAY);

  it('accepts a normal night', () => {
    expect(check({})).toBeNull();
    expect(check({ night: '2025-01-01', note: '  fine  ' })).toBeNull();
  });
  it('refuses tonight and the future', () => {
    expect(check({ night: TODAY })).toBe('sleep-night');
    expect(check({ night: '2026-12-31' })).toBe('sleep-night');
    expect(check({ night: 'yesterday' })).toBe('sleep-night');
  });
  it('checks the times and the length', () => {
    expect(check({ bedtime: '25:00' })).toBe('sleep-time');
    expect(check({ wake: '07:50', bedtime: '07:50' })).toBe('sleep-zero');
    expect(check({ bedtime: '20:00', wake: '15:00' })).toBe('sleep-too-long');
    expect(check({ bedtime: '20:00', wake: '14:00' })).toBeNull();
  });
  it('checks quality and note length', () => {
    for (const quality of [0, 6, 2.5]) expect(check({ quality })).toBe('sleep-quality');
    expect(check({ note: 'x'.repeat(201) })).toBe('sleep-note-too-long');
    expect(check({ note: 'x'.repeat(200) })).toBeNull();
  });
});

describe('parseSleepGoal', () => {
  it('falls back to 00:30 and 8 hours field by field', () => {
    expect(parseSleepGoal(undefined)).toEqual(DEFAULT_SLEEP_GOAL);
    expect(parseSleepGoal({ bedtime: '23:30', minutes: 100 })).toEqual({ bedtime: '23:30', minutes: 480 });
    expect(parseSleepGoal({ bedtime: '24:00', minutes: 450 })).toEqual({ bedtime: '00:30', minutes: 450 });
  });
});

describe('statistics', () => {
  const records = [
    rec('2026-12-07', '00:20', '07:50', 4), // Monday night, 450 min, 10 min from goal
    rec('2026-12-08', '23:30', '06:30', 2), // 420 min, 60 min early
    rec('2026-12-09', '01:00', '09:30', 5), // 510 min, 30 min late
    rec('2026-12-06', '22:00', '06:00', 3, 1), // deleted
  ];

  it('picks the live nights of a range, oldest first', () => {
    expect(recordsInRange(records, 'all', TODAY).map((r) => r.night)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(recordsInRange(records, 7, '2026-12-15').map((r) => r.night)).toEqual(['2026-12-08', '2026-12-09']);
  });

  it('summarizes averages, regularity, early rate and debt', () => {
    const live = recordsInRange(records, 'all', TODAY);
    const s = summarizeSleep(live, DEFAULT_SLEEP_GOAL);
    expect(s.nights).toBe(3);
    expect(s.avgMinutes).toBe(460);
    expect(s.avgQuality).toBeCloseTo(11 / 3);
    expect(offsetToTime(s.avgBedOffset ?? 0)).toBe('00:17'); // (380 + 330 + 420) / 3 = 376.67 min after 18:00, rounded
    expect(s.regularity).toBeCloseTo(2 / 3); // within ±30 min of 00:30: 00:20 and 01:00
    expect(s.earlyRate).toBeCloseTo(2 / 3); // 00:20 and 23:30
    expect(s.debtMinutes).toBe(30 + 60 - 30);
  });

  it('summarizes nothing as unknown, not zero', () => {
    expect(summarizeSleep([], DEFAULT_SLEEP_GOAL)).toMatchObject({ nights: 0, avgMinutes: null, regularity: null, debtMinutes: 0 });
  });

  it('averages by weekday of the night, Monday first', () => {
    const live = recordsInRange(records, 'all', TODAY);
    expect(weekdayAverages(live)).toEqual([450, 420, 510, null, null, null, null]);
  });

  it('accumulates debt night by night', () => {
    expect(debtSeries(recordsInRange(records, 'all', TODAY), 480).map((p) => p.debt)).toEqual([30, 90, 60]);
  });

  it('bins durations, keeping empty buckets between', () => {
    const live = [rec('2026-12-01', '23:00', '05:10'), rec('2026-12-02', '23:00', '06:20'), rec('2026-12-03', '23:00', '06:50')];
    expect(durationHistogram(live)).toEqual([
      { from: 360, count: 1 },
      { from: 390, count: 0 },
      { from: 420, count: 1 },
      { from: 450, count: 1 },
    ]);
    expect(durationHistogram([])).toEqual([]);
  });

  it('averages per month of the night', () => {
    const live = [rec('2026-11-30', '23:00', '07:00'), rec('2026-12-01', '23:00', '06:00'), rec('2026-12-02', '23:00', '08:00')];
    expect(monthlyAverages(live)).toEqual([
      { month: '2026-11', minutes: 480, nights: 1 },
      { month: '2026-12', minutes: 480, nights: 2 },
    ]);
  });
});

describe('sleepFormDefaults', () => {
  const own = { ...rec('2026-12-09', '00:10', '07:40', 5), note: 'tea' };
  const latest = rec('2026-12-08', '23:50', '07:20', 2);
  it('edits the night’s own record as it is', () => {
    expect(sleepFormDefaults('2026-12-09', own, latest, DEFAULT_SLEEP_GOAL)).toEqual({ night: '2026-12-09', bedtime: '00:10', wake: '07:40', quality: 5, note: 'tea' });
  });
  it('otherwise starts from the latest night’s times', () => {
    expect(sleepFormDefaults('2026-12-09', undefined, latest, DEFAULT_SLEEP_GOAL)).toEqual({ night: '2026-12-09', bedtime: '23:50', wake: '07:20', quality: 3, note: '' });
  });
  it('and from the goal before any record exists', () => {
    expect(sleepFormDefaults('2026-12-09', undefined, undefined, DEFAULT_SLEEP_GOAL)).toMatchObject({ bedtime: '00:30', wake: '08:30', quality: 3 });
  });
});
