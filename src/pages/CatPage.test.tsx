// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PurrsistDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { MILESTONES_SEEN_KEY } from '../db/milestonesRepo';
import { addDays, toDateStr } from '../lib/dates';
import { renderApp, testDb } from '../test/renderApp';

let db: PurrsistDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  await db?.delete();
  db = undefined;
});

const today = () => toDateStr(new Date());
const daysBack = (n: number) => Array.from({ length: n }, (_, i) => addDays(today(), -(i + 1)));

/** A habit done every day of the last `streak` days (today still open). */
async function habitWithStreak(target: PurrsistDB, name: string, streak: number) {
  const habit = await createHabit(
    target,
    { name, color: 'blue', startDate: addDays(today(), -30), nextDayConfirm: false, pinned: false },
    today(),
  );
  const now = Date.now();
  await target.completions.bulkPut(
    daysBack(streak).map((date) => ({ id: `${habit.id}:${date}`, habitId: habit.id, date, source: 'on-time' as const, createdAt: now, updatedAt: now, deletedAt: null })),
  );
  return habit;
}

async function checkInStreak(target: PurrsistDB, streak: number) {
  const now = Date.now();
  await target.checkIns.bulkPut(
    daysBack(streak).map((date) => ({ id: date, date, source: 'on-time' as const, fish: 10, clover: false, createdAt: now, updatedAt: now, deletedAt: null })),
  );
}

/** The app has looked at its milestones once (an empty database marks none). */
async function settled(app: { db: PurrsistDB }) {
  await waitFor(async () => expect(await app.db.kv.get(MILESTONES_SEEN_KEY)).toBeTruthy());
}

describe('milestone celebration', () => {
  it('celebrates a milestone reached while the app is open, once', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    await settled(app);

    await habitWithStreak(app.db, 'Reading', 7);
    const card = await screen.findByRole('dialog', { name: '达成里程碑！' });
    expect(within(card).getByText('「Reading」连续 7 天')).toBeTruthy();
    expect(within(card).getByText(/\+14/)).toBeTruthy();

    await user.click(within(card).getByRole('button', { name: '好耶' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const seen = (await app.db.kv.get(MILESTONES_SEEN_KEY))?.value as string[];
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^habit:.+:7$/);

    // A second check-in streak milestone brings a new card; the first never comes back.
    await checkInStreak(app.db, 7);
    const next = await screen.findByRole('dialog', { name: '达成里程碑！' });
    expect(within(next).getByText('连续签到 7 天')).toBeTruthy();
    expect(within(next).queryByText('「Reading」连续 7 天')).toBeNull();

    // "See the wall" closes the card and opens the cat page.
    await user.click(within(next).getByRole('link', { name: '去成就墙' }));
    expect(await screen.findByRole('heading', { name: '猫咪', level: 1 })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps quiet about milestones reached before the first launch', async () => {
    const seeded = testDb();
    db = seeded;
    await habitWithStreak(seeded, 'Reading', 8);
    await checkInStreak(seeded, 7);

    const app = renderApp('/', seeded);
    await settled(app);
    expect((await app.db.kv.get(MILESTONES_SEEN_KEY))?.value).toHaveLength(2);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('waits for an open dialog to close first', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    await settled(app);

    await user.click(await screen.findByRole('button', { name: '新习惯' }));
    expect(await screen.findByRole('dialog', { name: '新习惯' })).toBeTruthy();
    await checkInStreak(app.db, 7);
    // Claimed straight away, shown only after the form closes.
    await waitFor(async () => expect((await app.db.kv.get(MILESTONES_SEEN_KEY))?.value).toEqual(['checkin:7']));
    expect(screen.queryByRole('dialog', { name: '达成里程碑！' })).toBeNull();

    await user.click(within(screen.getByRole('dialog', { name: '新习惯' })).getByRole('button', { name: '关闭' }));
    expect(await screen.findByRole('dialog', { name: '达成里程碑！' })).toBeTruthy();
  });

  it('closes when the page changes under it, and from the wall itself', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    await settled(app);

    await checkInStreak(app.db, 7);
    expect(await screen.findByRole('dialog', { name: '达成里程碑！' })).toBeTruthy();
    // Say, the back button.
    await act(async () => {
      await app.router.navigate('/stats');
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await act(async () => {
      await app.router.navigate('/cat');
    });
    await habitWithStreak(app.db, 'Reading', 7);
    const card = await screen.findByRole('dialog', { name: '达成里程碑！' });
    await user.click(within(card).getByRole('link', { name: '去成就墙' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(app.router.state.location.pathname).toBe('/cat');
  });
});

describe('after check-in on a computer', () => {
  beforeEach(() => {
    const original = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) =>
      query === '(pointer: fine)'
        ? ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } as unknown as MediaQueryList)
        : original(query),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  /** Checks in on day 7 of a streak; returns the milestone card. */
  async function checkInToMilestone() {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    await settled(app);
    await checkInStreak(app.db, 6);
    await user.click(await screen.findByRole('button', { name: /^签到/ }));
    const card = await screen.findByRole('dialog', { name: '达成里程碑！' });
    expect(within(card).getByText('连续签到 7 天')).toBeTruthy();
    return { user, card };
  }

  it('asks about last night once the milestone card is closed', async () => {
    const { user, card } = await checkInToMilestone();
    // The question comes 1.2 s after checking in (2.6 s with a clover), and waits behind the card.
    await pause(1400);
    expect(screen.queryByRole('dialog', { name: '昨晚睡得怎么样？' })).toBeNull();

    await user.click(within(card).getByRole('button', { name: '好耶' }));
    expect(await screen.findByRole('dialog', { name: '昨晚睡得怎么样？' }, { timeout: 3000 })).toBeTruthy();
  });

  it('drops the question when the card leads away from Today', async () => {
    const { user, card } = await checkInToMilestone();
    await user.click(within(card).getByRole('link', { name: '去成就墙' }));
    expect(await screen.findByRole('heading', { name: '猫咪', level: 1 })).toBeTruthy();
    await pause(2800);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Cat page', () => {
  it('shows the pocket and lights the medals reached, with the way to the next', async () => {
    const seeded = testDb();
    db = seeded;
    const reading = await habitWithStreak(seeded, 'Reading', 8);
    await checkInStreak(seeded, 3);

    const app = renderApp('/cat', seeded);
    expect(await screen.findByRole('heading', { name: '猫咪', level: 1 })).toBeTruthy();
    expect(screen.getByText('已经拿到 1 枚徽章，小猫为你骄傲')).toBeTruthy();
    // 8 marks ×2 + 3 check-ins ×10 + the 7-day medal's 14.
    const pocket = screen.getByRole('group', { name: '我的口袋' });
    expect(within(pocket).getByText(String(16 + 30 + 14))).toBeTruthy();

    const wall = screen.getByRole('region', { name: '成就墙' });
    expect(within(wall).getByText('已获得 1 枚')).toBeTruthy();

    const checkins = within(wall).getByRole('region', { name: '签到' });
    expect(within(checkins).getByText('现在连续签到 3 天')).toBeTruthy();
    expect(within(checkins).getByText('下一枚 7 天 · 还差 4 天')).toBeTruthy();
    expect(within(checkins).getByRole('img', { name: '连续签到 7 天：还差 4 天 · 可得 14 小鱼干' })).toBeTruthy();
    expect(within(checkins).getByRole('img', { name: '连续签到 21 天：还没达成 · 可得 42 小鱼干' })).toBeTruthy();

    const habits = within(wall).getByRole('region', { name: '习惯' });
    expect(within(habits).getByRole('link', { name: 'Reading' }).getAttribute('href')).toBe(`/habit/${reading.id}`);
    expect(within(habits).getByRole('img', { name: /^「Reading」连续 7 天：.+达成 · \+14 小鱼干$/ })).toBeTruthy();
    expect(within(habits).getByText('下一枚 21 天 · 还差 13 天')).toBeTruthy();

    const focus = within(wall).getByRole('region', { name: '专注' });
    expect(within(focus).getByText('累计专注 0 小时')).toBeTruthy();
    expect(within(focus).getByText('下一枚 10 小时 · 还差 10 小时')).toBeTruthy();
    expect(app.router.state.location.pathname).toBe('/cat');
  });
});
