// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { MILESTONES_SEEN_KEY } from '../db/milestonesRepo';
import { addDays, toDateStr } from '../lib/dates';
import { renderApp, testDb } from '../test/renderApp';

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
const daysBack = (n: number) => Array.from({ length: n }, (_, i) => addDays(today(), -(i + 1)));

/** A habit done every day of the last `streak` days (today still open). */
async function habitWithStreak(target: MeowmentumDB, name: string, streak: number) {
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

async function checkInStreak(target: MeowmentumDB, streak: number) {
  const now = Date.now();
  await target.checkIns.bulkPut(
    daysBack(streak).map((date) => ({ id: date, date, source: 'on-time' as const, fish: 10, clover: false, createdAt: now, updatedAt: now, deletedAt: null })),
  );
}

/** The app has looked at its milestones once (an empty database marks none). */
async function settled(app: { db: MeowmentumDB }) {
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
    // The cat page draws every shop preview, which takes happy-dom a while.
    const card = await screen.findByRole('dialog', { name: '达成里程碑！' }, { timeout: 5000 });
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

describe('shop', () => {
  /** A pocket of fish and clovers, without milestones in the way. */
  async function pocket(target: MeowmentumDB, fish: number, clovers = 0) {
    await target.ledger.put({
      id: crypto.randomUUID(),
      kind: 'card-buy',
      fish,
      clovers,
      cards: 0,
      date: today(),
      ref: null,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
  }

  it('buys a cat after a confirmation, then switches back and forth', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    await pocket(seeded, 350);
    renderApp('/cat', seeded);

    const cats = await screen.findByRole('region', { name: '猫咪' }, { timeout: 5000 });
    expect(within(cats).getByText('当前伙伴')).toBeTruthy();
    expect((within(cats).getByRole('button', { name: '买奶牛猫，500 小鱼干' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(cats).getByText('还差 150')).toBeTruthy();

    await user.click(within(cats).getByRole('button', { name: '买黑猫，300 小鱼干' }));
    const dialog = await screen.findByRole('dialog', { name: '买下黑猫？' });
    expect(within(dialog).getByText('花 300 小鱼干，买完马上换上。买了就归你，不能退。')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: '买下' }));

    expect(await screen.findByText('黑猫是你的了！')).toBeTruthy();
    expect(await screen.findByRole('heading', { name: '黑猫', level: 2 })).toBeTruthy();
    expect(await within(screen.getByRole('group', { name: '我的口袋' })).findByText('50')).toBeTruthy();

    await user.click(within(cats).getByRole('button', { name: '换成它' }));
    expect(await screen.findByRole('heading', { name: '橘猫', level: 2 })).toBeTruthy();
  });

  it('wears and takes off accessories, one per slot', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    await pocket(seeded, 240, 3);
    renderApp('/cat', seeded);

    const accessories = await screen.findByRole('region', { name: '配件' }, { timeout: 5000 });
    for (const name of ['蝴蝶结，40 小鱼干', '皇冠，200 小鱼干']) {
      await user.click(within(accessories).getByRole('button', { name: `买${name}` }));
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '买下' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    // The crown replaced the bow on the head.
    await waitFor(() => expect(within(accessories).queryAllByRole('button', { name: '戴上' })).toHaveLength(1));
    expect(within(accessories).getAllByRole('button', { name: '摘下' })).toHaveLength(1);

    const limited = screen.getByRole('region', { name: '四叶草限定' });
    await user.click(within(limited).getByRole('button', { name: '买四叶草发卡，3 四叶草' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '买下' }));
    await waitFor(() => expect(within(accessories).queryAllByRole('button', { name: '戴上' })).toHaveLength(2));
    expect(within(limited).getByRole('button', { name: '摘下' })).toBeTruthy();

    await user.click(within(limited).getByRole('button', { name: '摘下' }));
    await waitFor(() => expect(within(limited).getByRole('button', { name: '戴上' })).toBeTruthy());
  });

  it('names the cat, and an empty name goes back to the breed', async () => {
    const user = userEvent.setup();
    const seeded = testDb();
    db = seeded;
    renderApp('/cat', seeded);

    await user.click(await screen.findByRole('button', { name: '改名字' }, { timeout: 5000 }));
    await user.type(screen.getByRole('textbox', { name: '小猫的名字' }), '  年糕  {Enter}');
    expect(await screen.findByRole('heading', { name: '年糕', level: 2 })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '改名字' }));
    await user.clear(screen.getByRole('textbox', { name: '小猫的名字' }));
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('heading', { name: '橘猫', level: 2 })).toBeTruthy();
  });
});
