// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { deleteHabit } from '../db/habitsRepo';
import { loadSleepGoal, saveSleep } from '../db/sleepRepo';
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

describe('Settings · sleep', () => {
  it('saves the goal and rebuilds a deleted early-night habit', async () => {
    const user = userEvent.setup();
    const app = renderApp('/settings#sleep');
    db = app.db;
    const today = toDateStr(new Date());
    const night = { night: addDays(today, -1), bedtime: '23:30', wake: '07:00', quality: 3, note: '' };
    const { habitCreated } = await saveSleep(app.db, night, today, 'Early');
    await deleteHabit(app.db, habitCreated!.id);

    await user.selectOptions(await screen.findByLabelText('目标时长'), '450');
    await waitFor(async () => expect((await loadSleepGoal(app.db)).minutes).toBe(450));
    fireEvent.change(screen.getByLabelText('目标入睡时间'), { target: { value: '23:45' } });
    await waitFor(async () => expect(await loadSleepGoal(app.db)).toEqual({ bedtime: '23:45', minutes: 450 }));

    expect(screen.getByText('早睡习惯已删除，不会再自动建立。')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '重新建立' }));
    expect(await screen.findByText('「早睡」按睡眠记录自动打勾，不用手动点。')).toBeTruthy();
    const rebuilt = (await app.db.habits.toArray()).filter((h) => h.deletedAt === null);
    expect(rebuilt.map((h) => [h.name, h.autoCheck])).toEqual([['早睡', 'sleep']]);
    // Judged by the new goal: 23:30 is no later than 23:45, so last night is checked.
    expect((await app.db.completions.get(`${rebuilt[0]!.id}:${night.night}`))?.deletedAt).toBeNull();
  });
});

describe('Settings · language', () => {
  afterEach(() => localStorage.removeItem('purrsist.locale'));

  it('switches the whole app to English and back, and remembers it', async () => {
    const user = userEvent.setup();
    const app = renderApp('/settings');
    db = app.db;

    await user.click(await screen.findByRole('button', { name: 'English' }));
    expect(await screen.findByRole('heading', { name: 'Settings', level: 1 })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Today' }).length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe('en-US');
    expect(localStorage.getItem('purrsist.locale')).toBe('en');

    await user.click(screen.getByRole('button', { name: '中文' }));
    expect(await screen.findByRole('heading', { name: '设置', level: 1 })).toBeTruthy();
    expect(document.documentElement.lang).toBe('zh-CN');
  });
});

describe('Settings · backup and startup', () => {
  it('explains where automatic backup works, and how to open at startup', async () => {
    const user = userEvent.setup();
    const app = renderApp('/settings');
    db = app.db;

    // happy-dom has no folder picker, like Safari or Firefox.
    expect(await screen.findByText(/这个浏览器不能自动写入文件夹/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '选择文件夹' })).toBeNull();

    await user.click(screen.getByText('开机自动打开'));
    expect(screen.getByText(/shell:startup/)).toBeTruthy();
  });
});
