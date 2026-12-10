// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { archiveHabit, createHabit } from '../db/habitsRepo';
import type { HabitColor } from '../domain/habitColors';
import type { CompletionSource } from '../domain/types';
import { addDays, toDateStr, type DateStr } from '../lib/dates';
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

const today = () => toDateStr(new Date());

async function habit(app: { db: MeowmentumDB }, name: string, color: HabitColor, startDaysAgo: number) {
  const t = today();
  return createHabit(app.db, { name, color, startDate: addDays(t, -startDaysAgo), nextDayConfirm: false, pinned: false }, t);
}

/** Check marks written straight to the table, so a backfill needs no card. */
async function mark(app: { db: MeowmentumDB }, habitId: string, daysAgo: readonly number[], source: CompletionSource = 'on-time') {
  const now = Date.now();
  await app.db.completions.bulkPut(
    daysAgo.map((n) => {
      const date: DateStr = addDays(today(), -n);
      return { id: `${habitId}:${date}`, habitId, date, source, createdAt: now, updatedAt: now, deletedAt: null };
    }),
  );
}

describe('Stats page', () => {
  it('invites a first habit when there is none', async () => {
    const app = renderApp('/stats');
    db = app.db;
    expect(await screen.findByRole('heading', { name: '还没有可以统计的习惯' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '去添加习惯' }).getAttribute('href')).toBe('/');
  });

  it('sums up every habit and draws a card per active habit', async () => {
    const user = userEvent.setup();
    const app = renderApp('/stats');
    db = app.db;
    // Reading: 21 days old, done the last 5 days before today plus a backfill 10 days ago; today still open.
    const reading = await habit(app, 'Reading', 'blue', 20);
    await mark(app, reading.id, [1, 2, 3, 4, 5]);
    await mark(app, reading.id, [10], 'backfill');
    // Water: a week old, done yesterday and today.
    const water = await habit(app, 'Water', 'aqua', 6);
    await mark(app, water.id, [0, 1]);
    // Archived: left out of the cards and the 30-day rate, kept in the total.
    const old = await habit(app, 'Stretch', 'green', 30);
    await mark(app, old.id, [20, 21, 22]);
    await archiveHabit(app.db, old.id);

    const tiles = await screen.findByRole('region', { name: '总览' });
    // 30 days: Reading 6 of 20, Water 2 of 7 → 8 of 27.
    await waitFor(() => expect(within(tiles).getByText('30%')).toBeTruthy());
    expect(within(tiles).getByText('合计 8 / 27')).toBeTruthy();
    expect(within(tiles).getByText('11')).toBeTruthy();
    expect(within(tiles).getByText('近 30 天 8 次')).toBeTruthy();
    expect(within(tiles).getByText('「Reading」')).toBeTruthy();
    expect(within(tiles).getByText('最佳 0 天')).toBeTruthy();

    const card = screen.getByRole('figure', { name: 'Reading' });
    expect(within(card).getByRole('link', { name: 'Reading' }).getAttribute('href')).toBe(`/habit/${reading.id}`);
    // Last 7 days: 5 of the 6 closed days.
    expect(within(card).getByText('83%')).toBeTruthy();
    expect(within(card).getAllByText('5 天')).toHaveLength(2); // current and best streak
    expect(screen.getByRole('figure', { name: 'Water' })).toBeTruthy();
    expect(screen.queryByRole('figure', { name: 'Stretch' })).toBeNull();
    expect(screen.getByText('另有 1 个已归档的习惯没有列出，可以在设置里找到它们。')).toBeTruthy();

    // The heatmap steps day by day from today, and says what each day was.
    const heatmap = within(card).getByRole('group', { name: /「Reading」的打卡热力图/ });
    heatmap.focus();
    await user.keyboard('{End}');
    await waitFor(() => expect(within(card).getByText(/: 待完成$/)).toBeTruthy());
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(within(card).getByText(/: 完成$/)).toBeTruthy());
    for (let i = 0; i < 9; i++) await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(within(card).getByText(/: 补签$/)).toBeTruthy());

    // Its table twin lists every day since the start, newest first.
    await user.click(within(card).getByRole('button', { name: '看数据' }));
    const rows = within(card).getAllByRole('row');
    expect(rows).toHaveLength(1 + 21);
    expect(within(rows[1]!).getByText('待完成')).toBeTruthy();
    expect(within(card).getAllByText('补签')).toHaveLength(1);
  });
});
