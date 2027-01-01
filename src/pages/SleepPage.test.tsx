// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { saveSleep } from '../db/sleepRepo';
import { addDays, toDateStr } from '../lib/dates';
import { renderApp } from '../test/renderApp';

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await db?.delete();
  db = undefined;
});

/** Log `count` nights ending last night, 23:30 → 07:00 (7.5 h), plus one older night. */
async function seed(app: { db: MeowmentumDB }, count: number) {
  const today = toDateStr(new Date());
  for (let i = 1; i <= count; i++) {
    await saveSleep(app.db, { night: addDays(today, -i), bedtime: '23:30', wake: '07:00', quality: 4, note: '' }, today, 'Early');
  }
  await saveSleep(app.db, { night: addDays(today, -60), bedtime: '01:30', wake: '07:30', quality: 2, note: 'late' }, today, 'Early');
}

describe('Sleep page', () => {
  it('keeps the night typed last when the lookup for an earlier keystroke answers late', async () => {
    const user = userEvent.setup();
    const app = renderApp('/sleep');
    db = app.db;
    await seed(app, 3);
    const today = toDateStr(new Date());
    const before = await app.db.sleep.get(addDays(today, -2));

    await user.click(await screen.findByRole('button', { name: '记录睡眠' }));
    await screen.findByRole('dialog', { name: '编辑睡眠记录' });
    const night = screen.getByLabelText<HTMLInputElement>('哪一晚');
    // Typing a date fires a change per keystroke; here the first lands on a logged night.
    fireEvent.change(night, { target: { value: addDays(today, -2) } });
    fireEvent.change(night, { target: { value: addDays(today, -10) } });

    // Both lookups have answered once the form treats the night as new.
    await screen.findByRole('dialog', { name: '记录睡眠' });
    expect(night.value).toBe(addDays(today, -10));
    fireEvent.change(screen.getByLabelText('入睡'), { target: { value: '22:15' } });
    await user.click(screen.getByRole('button', { name: /^保存/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await app.db.sleep.get(addDays(today, -10)))?.bedtime).toBe('22:15');
    // The night passed through on the way is untouched.
    expect(await app.db.sleep.get(addDays(today, -2))).toEqual(before);
  });

  it('invites the first record when nothing is logged', async () => {
    const app = renderApp('/sleep');
    db = app.db;
    expect(await screen.findByRole('heading', { name: '还没有睡眠记录' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '记录昨晚' })).toBeTruthy();
  });

  it('draws the range, the tiles, every chart and the night list', async () => {
    // Mid-month, so the five recent nights share one month whatever today is.
    // Only the clock is fake: timers stay real so the screens keep updating.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 20, 12));
    const user = userEvent.setup();
    const app = renderApp('/sleep');
    db = app.db;
    await seed(app, 5);

    // Default range is 30 days: the 60-day-old night is outside it.
    expect(await screen.findByText('记了 5 晚')).toBeTruthy();
    for (const title of ['每晚睡了多久', '几点睡、几点起', '睡眠债', '星期几睡得多', '时长分布', '睡得久，睡得好吗']) {
      expect(screen.getByRole('figure', { name: title })).toBeTruthy();
    }
    // One month only, so no monthly chart yet.
    expect(screen.queryByRole('figure', { name: '每月平均' })).toBeNull();
    const tiles = screen.getByRole('region', { name: '平均值' });
    expect(within(tiles).getByText('7.5')).toBeTruthy();
    expect(within(tiles).getByText('23:30')).toBeTruthy();

    // Every chart has a table twin.
    const duration = screen.getByRole('figure', { name: '每晚睡了多久' });
    await user.click(within(duration).getByRole('button', { name: '看数据' }));
    expect(within(duration).getAllByRole('row')).toHaveLength(6);
    expect(within(duration).getAllByText('7.5h')).toHaveLength(5);

    // "All" brings in the old night and a second month.
    await user.click(screen.getByRole('button', { name: '全部' }));
    expect(await screen.findByText('记了 6 晚')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('figure', { name: '每月平均' })).toBeTruthy());
    expect(screen.getByRole('button', { name: /late/ })).toBeTruthy();
  });

  it('steps through a chart with the arrow keys', async () => {
    const user = userEvent.setup();
    const app = renderApp('/sleep');
    db = app.db;
    await seed(app, 3);

    const debt = await screen.findByRole('figure', { name: '睡眠债' });
    const plot = within(debt).getByRole('group');
    plot.focus();
    await user.keyboard('{End}');
    // Three nights of 7.5 h against an 8 h goal: 1.5 h owed by last night.
    await waitFor(() => expect(within(debt).getByText(/累计欠睡 1\.5h/)).toBeTruthy());
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(within(debt).getByText(/累计欠睡 1h/)).toBeTruthy());
  });
});
