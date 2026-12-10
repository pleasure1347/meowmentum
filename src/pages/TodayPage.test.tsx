// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { createHabit } from '../db/habitsRepo';
import { toDateStr } from '../lib/dates';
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

describe('Today page', () => {
  it('creates a habit from the empty state and lists it', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;

    await user.click(await screen.findByRole('button', { name: '新习惯' }));
    await user.type(screen.getByLabelText('名称'), 'Water');
    await user.click(screen.getByRole('button', { name: '创建' }));

    expect(await screen.findByRole('checkbox', { name: /Water/ })).toBeTruthy();
    const saved = await app.db.habits.toArray();
    expect(saved.map((h) => h.name)).toEqual(['Water']);
  });

  it('checks today off and unchecks it again', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;
    const today = toDateStr(new Date());
    const habit = await createHabit(
      app.db,
      { name: 'Reading', color: 'blue', startDate: today, nextDayConfirm: false, pinned: false },
      today,
    );

    const check = await screen.findByRole('checkbox', { name: /Reading/ });
    expect(check.getAttribute('aria-checked')).toBe('false');

    await user.click(check);
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Reading/ }).getAttribute('aria-checked')).toBe('true'));
    const done = await app.db.completions.get(`${habit.id}:${today}`);
    expect(done?.deletedAt).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: /Reading/ }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /Reading/ }).getAttribute('aria-checked')).toBe('false'));
    const undone = await app.db.completions.get(`${habit.id}:${today}`);
    expect(undone === undefined || undone.deletedAt !== null).toBe(true);
  });

  it('checks in once a day, wakes the cat and pays 10 fish', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;

    expect(await screen.findByRole('img', { name: /小猫在睡觉/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^签到/ }));

    expect(await screen.findByText('今天已签到')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^签到/ })).toBeNull();
    expect(screen.getByRole('img', { name: /小猫醒着/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('group', { name: '我的口袋' }).textContent).toMatch(/^小鱼干10四叶草[01]/));
    expect(await app.db.checkIns.count()).toBe(1);
  });

  it('records last night from the summary row: early habit checked, +2 for the night, +2 for the check', async () => {
    const user = userEvent.setup();
    const app = renderApp('/');
    db = app.db;

    await user.click(await screen.findByRole('button', { name: /昨晚的睡眠还没记录/ }));
    fireEvent.change(await screen.findByLabelText('入睡'), { target: { value: '23:40' } });
    fireEvent.change(screen.getByLabelText('起床'), { target: { value: '07:10' } });
    await user.click(screen.getByRole('radio', { name: '4 分：不错' }));
    // An early night shows both rewards on the button: +2 for the record, +2 for the 早睡 check.
    expect(screen.getByRole('button', { name: /^保存\s*\+4/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('入睡'), { target: { value: '01:10' } });
    expect(screen.getByRole('button', { name: /^保存\s*\+2/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('入睡'), { target: { value: '23:40' } });
    await user.click(screen.getByRole('button', { name: /^保存/ }));

    expect(await screen.findByRole('button', { name: /昨晚 7.5h · 23:40 入睡/ })).toBeTruthy();
    expect(await screen.findByText('记好了 · +4 小鱼干')).toBeTruthy();
    // Next-day habit: last night is yesterday's cell; tonight's cell stays open.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /早睡」（昨天）/ }).getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByRole('checkbox', { name: /早睡」（今天）/ }).getAttribute('aria-checked')).toBe('false');
    await waitFor(() => expect(screen.getByRole('group', { name: '我的口袋' }).textContent).toMatch(/^小鱼干4四叶草0/));
    const saved = await app.db.sleep.toArray();
    expect(saved.map((r) => [r.bedtime, r.wake, r.quality, r.source])).toEqual([['23:40', '07:10', 4, 'on-time']]);
  });
});
