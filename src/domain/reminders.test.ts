import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDER_SETTINGS, dueReminders, parseReminderSettings, type ReminderInput } from './reminders';
import type { Habit } from './types';

const TODAY = '2026-12-10';

const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  color: 'blue',
  order: 0,
  startDate: '2026-12-01',
  nextDayConfirm: false,
  pinnedAt: null,
  archivedAt: null,
  autoCheck: null,
  focusGoal: null,
  private: false,
  reminder: null,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  ...extra,
});

const input = (extra: Partial<ReminderInput> = {}): ReminderInput => ({
  settings: DEFAULT_REMINDER_SETTINGS,
  habits: [habit('water'), habit('read')],
  doneToday: new Set(),
  today: TODAY,
  now: '21:30',
  shown: new Set(),
  ...extra,
});

describe('reminder settings', () => {
  it('default to on at 21:30 and survive junk', () => {
    expect(parseReminderSettings(undefined)).toEqual({ enabled: true, time: '21:30' });
    expect(parseReminderSettings({ enabled: false, time: '25:00' })).toEqual({ enabled: false, time: '21:30' });
    expect(parseReminderSettings({ enabled: 'yes', time: '08:15' })).toEqual({ enabled: true, time: '08:15' });
  });
});

describe('dueReminders', () => {
  it('reminds once the daily time comes, counting the unchecked habits', () => {
    expect(dueReminders(input({ now: '21:29' }))).toEqual([]);
    expect(dueReminders(input())).toEqual([{ id: `daily:${TODAY}`, kind: 'daily', count: 2 }]);
    expect(dueReminders(input({ now: '23:59', doneToday: new Set(['water']) }))).toMatchObject([{ kind: 'daily', count: 1 }]);
  });

  it('stays quiet when everything is done, it was shown already, or reminders are off', () => {
    expect(dueReminders(input({ doneToday: new Set(['water', 'read']) }))).toEqual([]);
    expect(dueReminders(input({ shown: new Set([`daily:${TODAY}`]) }))).toEqual([]);
    expect(dueReminders(input({ settings: { enabled: false, time: '21:30' } }))).toEqual([]);
  });

  it('leaves out habits that cannot be checked by hand tonight', () => {
    const habits = [
      habit('later', { nextDayConfirm: true }),
      habit('sleep', { autoCheck: 'sleep', nextDayConfirm: true }),
      habit('resting', { archivedAt: 5 }),
      habit('gone', { deletedAt: 5 }),
      habit('tomorrow', { startDate: '2026-12-11' }),
    ];
    expect(dueReminders(input({ habits }))).toEqual([]);
    expect(dueReminders(input({ habits: [...habits, habit('goal', { autoCheck: 'focus', focusGoal: 4 })] }))).toMatchObject([
      { kind: 'daily', count: 1 },
    ]);
  });

  it("brings up a habit's own reminder at its time, once, unless it is done", () => {
    const habits = [habit('water', { reminder: '09:00' }), habit('read')];
    expect(dueReminders(input({ habits, now: '08:59' }))).toEqual([]);
    expect(dueReminders(input({ habits, now: '09:00' }))).toMatchObject([{ id: `habit:water:${TODAY}`, kind: 'habit', habit: { id: 'water' } }]);
    expect(dueReminders(input({ habits, now: '10:00', shown: new Set([`habit:water:${TODAY}`]) }))).toEqual([]);
    expect(dueReminders(input({ habits, now: '10:00', doneToday: new Set(['water']) }))).toEqual([]);
    // Both at night: the habit's own, then the daily one.
    expect(dueReminders(input({ habits, now: '22:00' })).map((r) => r.kind)).toEqual(['habit', 'daily']);
  });
});
