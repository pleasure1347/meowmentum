// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { addDays, toDateStr } from '../lib/dates';
import { renderApp } from '../test/renderApp';

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  await db?.delete();
  db = undefined;
});

describe('Habit detail page', () => {
  it('adds recent rates, the heatmap, the weekday analysis and the monthly trend', async () => {
    const user = userEvent.setup();
    const today = toDateStr(new Date());
    const app = renderApp('/');
    db = app.db;
    // 41 days old, so it always spans two months; done the 5 days before today.
    const habit = await createHabit(
      app.db,
      { name: 'Reading', color: 'blue', startDate: addDays(today, -40), nextDayConfirm: false, pinned: false },
      today,
    );
    const now = Date.now();
    await app.db.completions.bulkPut(
      [1, 2, 3, 4, 5].map((n) => {
        const date = addDays(today, -n);
        return { id: `${habit.id}:${date}`, habitId: habit.id, date, source: 'on-time' as const, createdAt: now, updatedAt: now, deletedAt: null };
      }),
    );
    await app.router.navigate(`/habit/${habit.id}`);

    const rates = await screen.findByRole('region', { name: '最近完成率' });
    expect(within(rates).getByText('近 7 天')).toBeTruthy();
    expect(within(rates).getByText('5 / 6 天')).toBeTruthy();
    expect(within(rates).getByText('83%')).toBeTruthy();
    expect(within(rates).getByText('5 / 40 天')).toBeTruthy(); // 365 days: everything since the start

    expect(screen.getByRole('figure', { name: '打卡热力图' })).toBeTruthy();
    expect(screen.getByRole('figure', { name: '每月趋势' })).toBeTruthy();
    const weekday = screen.getByRole('figure', { name: '星期分析' });
    await user.click(within(weekday).getByRole('button', { name: '看数据' }));
    expect(within(weekday).getAllByRole('row')).toHaveLength(1 + 7);

    // The calendar is still there for backfilling.
    expect(screen.getByRole('region', { name: '打卡日历' })).toBeTruthy();
  });

  it('waits two weeks before analysing weekdays', async () => {
    const today = toDateStr(new Date());
    const app = renderApp('/');
    db = app.db;
    const habit = await createHabit(
      app.db,
      { name: 'Water', color: 'aqua', startDate: today, nextDayConfirm: false, pinned: false },
      today,
    );
    await app.router.navigate(`/habit/${habit.id}`);

    expect(await screen.findByText('开始满 14 天后，这里会显示星期分析。')).toBeTruthy();
    expect(screen.queryByRole('figure', { name: '星期分析' })).toBeNull();
    expect(screen.queryByRole('figure', { name: '每月趋势' })).toBeNull();
    // Nothing counted yet: today is still open.
    expect(within(screen.getByRole('region', { name: '最近完成率' })).getAllByText('—')).toHaveLength(3);
  });
});
