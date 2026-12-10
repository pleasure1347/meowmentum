// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOCUS_TIMER_KEY } from '../components/focus/FocusProvider';
import type { MeowmentumDB } from '../db/db';
import { loadWallet } from '../db/economyRepo';
import { createHabit } from '../db/habitsRepo';
import { renderApp } from '../test/renderApp';

let db: MeowmentumDB | undefined;

const TODAY = '2026-12-09';
/** Local time on the test day. */
const at = (h: number, m = 0, s = 0) => new Date(2026, 11, 9, h, m, s);

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

beforeEach(() => {
  // Only the clock is fake: timers stay real so the screens keep updating.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at(10));
  localStorage.removeItem(FOCUS_TIMER_KEY);
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  localStorage.removeItem(FOCUS_TIMER_KEY);
  await db?.delete();
  db = undefined;
});

/** Move the clock and let the app notice, as when the window comes back into focus. */
function jumpTo(time: Date) {
  vi.setSystemTime(time);
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });
}

const clock = () => screen.getByRole('timer').textContent;

async function startFocus(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^开始专注/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: '暂停' })).toBeTruthy());
}

describe('Focus page', () => {
  it('runs a pomodoro to its end time: +3 fish, a short break, the session logged', async () => {
    const user = userEvent.setup();
    const app = renderApp('/focus');
    db = app.db;

    await screen.findByRole('timer');
    expect(clock()).toBe('25:00');
    expect(screen.getByText('准备好了')).toBeTruthy();
    expect(screen.getByText('完成第一个番茄后，这里会出现统计。')).toBeTruthy();

    await startFocus(user);
    expect(screen.getByText('专注中')).toBeTruthy();
    expect(screen.getByText('10:25 结束，之后短休息 5 分钟')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(FOCUS_TIMER_KEY)!).run).toMatchObject({ phase: 'focus', endsAt: at(10, 25).getTime() });

    jumpTo(at(10, 25, 1));
    expect(await screen.findByText('完成一个番茄 · +3 小鱼干')).toBeTruthy();
    expect(screen.getByText('短休息')).toBeTruthy();
    expect(screen.getByRole('img', { name: /叼来了小鱼干/ })).toBeTruthy();
    const [session] = await app.db.focusSessions.toArray();
    expect(session).toMatchObject({
      status: 'completed',
      date: TODAY,
      startedAt: at(10).getTime(),
      endedAt: at(10, 25).getTime(),
      focusedMs: 25 * 60_000,
    });
    expect((await loadWallet(app.db)).fish).toBe(3);
    expect(await screen.findByText('1 个番茄 · 25 分钟')).toBeTruthy();
    // The stats appear with the first pomodoro.
    expect(screen.getByRole('group', { name: '时间范围' })).toBeTruthy();
    expect(screen.getByText('完成 1 个番茄')).toBeTruthy();

    jumpTo(at(10, 30, 2));
    expect(await screen.findByText('休息结束，准备下一个番茄吧')).toBeTruthy();
    expect(screen.getByText('准备好了')).toBeTruthy();
    expect(clock()).toBe('25:00');
  });

  it('logs a given-up focus as unfinished, without fish; under a minute only cancels', async () => {
    const user = userEvent.setup();
    const app = renderApp('/focus');
    db = app.db;

    await startFocus(user);
    jumpTo(at(10, 10));
    await user.click(screen.getByRole('button', { name: '放弃' }));
    const dialog = await screen.findByRole('dialog', { name: '放弃这个番茄？' });
    expect(within(dialog).getByText(/已经专注了 10 分钟/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: '放弃' }));

    expect(await screen.findByText('已放弃，记为没完成')).toBeTruthy();
    const [session] = await app.db.focusSessions.toArray();
    expect(session).toMatchObject({ status: 'abandoned', focusedMs: 10 * 60_000 });
    expect((await loadWallet(app.db)).fish).toBe(0);
    expect(await screen.findByText('没完成')).toBeTruthy();

    // A second one given up within the minute leaves nothing behind.
    await startFocus(user);
    vi.setSystemTime(at(10, 10, 30));
    await user.click(screen.getByRole('button', { name: '放弃' }));
    const second = await screen.findByRole('dialog', { name: '放弃这个番茄？' });
    expect(within(second).getByText('还不到 1 分钟，放弃后不会留下记录。')).toBeTruthy();
    await user.click(within(second).getByRole('button', { name: '放弃' }));
    expect(await screen.findByText('不到 1 分钟，已取消，不留记录')).toBeTruthy();
    expect(await app.db.focusSessions.count()).toBe(1);
  });

  it('freezes the clock while paused and leaves the pause out of the focus time', async () => {
    const user = userEvent.setup();
    const app = renderApp('/focus');
    db = app.db;

    await startFocus(user);
    vi.setSystemTime(at(10, 5));
    await user.click(screen.getByRole('button', { name: '暂停' }));
    await waitFor(() => expect(clock()).toBe('20:00'));
    expect(screen.getByText('已暂停')).toBeTruthy();

    // Long after the original end time, a paused focus is still waiting.
    jumpTo(at(10, 40));
    expect(clock()).toBe('20:00');
    await user.click(screen.getByRole('button', { name: '继续' }));
    await waitFor(() => expect(screen.getByText('专注中')).toBeTruthy());
    expect(clock()).toBe('20:00');

    jumpTo(at(11, 0, 1));
    expect(await screen.findByText('完成一个番茄 · +3 小鱼干')).toBeTruthy();
    const [session] = await app.db.focusSessions.toArray();
    expect(session).toMatchObject({ startedAt: at(10).getTime(), endedAt: at(11).getTime(), focusedMs: 25 * 60_000 });
  });

  it('checks a habit with a pomodoro goal once the goal is met', async () => {
    const user = userEvent.setup();
    const app = renderApp('/focus');
    db = app.db;
    const habit = await createHabit(
      app.db,
      { name: 'Deep work', color: 'violet', startDate: TODAY, nextDayConfirm: false, pinned: false, focusGoal: 1 },
      TODAY,
    );

    await startFocus(user);
    jumpTo(at(10, 25, 1));
    expect(await screen.findByText('「Deep work」今天的番茄目标达成，已打勾')).toBeTruthy();
    expect(await app.db.completions.get(`${habit.id}:${TODAY}`)).toMatchObject({ source: 'on-time', deletedAt: null });
    // 3 for the pomodoro, 2 for the check.
    expect((await loadWallet(app.db)).fish).toBe(5);

    await act(() => app.router.navigate('/'));
    expect(await screen.findByText(/今天番茄 1\/1/)).toBeTruthy();
    expect((await screen.findByRole('checkbox', { name: /Deep work/ })).getAttribute('aria-checked')).toBe('true');
  });
});

describe('Pomodoro goals on Today', () => {
  it('explains a goal habit’s check instead of ticking it, with a way to the timer', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    await createHabit(
      app.db,
      { name: 'Deep work', color: 'violet', startDate: TODAY, nextDayConfirm: false, pinned: false, focusGoal: 2 },
      TODAY,
    );

    expect(await screen.findByText(/今天番茄 0\/2/)).toBeTruthy();
    await user.click(await screen.findByRole('checkbox', { name: /Deep work/ }));
    expect(await screen.findByText('还差 2 个番茄，做完自动打勾')).toBeTruthy();
    expect(await app.db.completions.count()).toBe(0);

    await user.click(screen.getByRole('button', { name: '去专注' }));
    expect(await screen.findByRole('heading', { level: 1, name: '专注' })).toBeTruthy();
  });

  it('sets a pomodoro goal from the habit form, which turns off next-day confirmation', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;

    await user.click(await screen.findByRole('button', { name: '新习惯' }));
    await user.type(screen.getByLabelText('名称'), 'Deep work');
    expect(screen.getByRole('switch', { name: '次日确认' })).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: '番茄目标' }));
    // A pomodoro goal settles the day by itself.
    expect(screen.queryByRole('switch', { name: '次日确认' })).toBeNull();
    fireEvent.change(screen.getByLabelText('每天几个番茄'), { target: { value: '3' } });
    await user.click(screen.getByRole('button', { name: '创建' }));

    await waitFor(async () => expect(await app.db.habits.count()).toBe(1));
    const [habit] = await app.db.habits.toArray();
    expect(habit).toMatchObject({ name: 'Deep work', autoCheck: 'focus', focusGoal: 3, nextDayConfirm: false });
    expect(await screen.findByText(/今天番茄 0\/3/)).toBeTruthy();
  });
});

describe('Focus settings', () => {
  it('saves new lengths, which the next focus uses', async () => {
    const user = userEvent.setup();
    const app = renderApp('/settings');
    db = app.db;

    const length = await screen.findByLabelText('专注时长');
    fireEvent.change(length, { target: { value: '30' } });
    await waitFor(async () => expect((await app.db.kv.get('focusSettings'))?.value).toMatchObject({ focusMinutes: 30 }));
    fireEvent.change(screen.getByLabelText('长休间隔'), { target: { value: '3' } });
    await waitFor(async () =>
      expect((await app.db.kv.get('focusSettings'))?.value).toMatchObject({ focusMinutes: 30, longBreakEvery: 3 }),
    );
    expect(screen.getByText('这台设备不弹桌面通知，结束时只有提示音。')).toBeTruthy();

    await act(() => app.router.navigate('/focus'));
    await screen.findByRole('timer');
    expect(clock()).toBe('30:00');
    expect(screen.getByText(/专注 30 分钟 · 休息 5 分钟 · 每 3 个番茄长休 15 分钟/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^开始专注/ }));
    await waitFor(() => expect(screen.getByText('10:30 结束，之后短休息 5 分钟')).toBeTruthy());
  });
});
