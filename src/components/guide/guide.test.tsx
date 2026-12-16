// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MeowmentumDB } from '../../db/db';
import { renderApp } from '../../test/renderApp';

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

beforeEach(() => localStorage.clear());

afterEach(async () => {
  cleanup();
  await db?.delete();
  db = undefined;
});

describe('welcome tour', () => {
  it('shows once on a first visit, steps through, and stays closed after', async () => {
    const user = userEvent.setup();
    const first = renderApp('/', undefined, { tour: true });
    db = first.db;
    const dialog = await screen.findByRole('dialog', { name: '欢迎来到 Meowmentum' });
    await user.click(within(dialog).getByRole('button', { name: '下一步' }));
    expect(await screen.findByRole('dialog', { name: '给习惯打勾' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '上一步' }));
    expect(await screen.findByRole('dialog', { name: '欢迎来到 Meowmentum' })).toBeTruthy();
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: '下一步' }));
    await user.click(await screen.findByRole('button', { name: '开始吧' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    cleanup();

    // Next visit: no tour by itself, but Settings can replay it.
    renderApp('/settings', first.db, { tour: true });
    await screen.findByRole('heading', { name: '设置' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: '重看新手引导' }));
    const replay = await screen.findByRole('dialog', { name: '欢迎来到 Meowmentum' });
    await user.click(within(replay).getByRole('button', { name: '跳过' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('page help', () => {
  it('explains how each main page works', async () => {
    const user = userEvent.setup();
    db = renderApp('/focus').db;
    await user.click(await screen.findByRole('button', { name: '「专注」怎么用' }));
    const dialog = await screen.findByRole('dialog', { name: '「专注」怎么用' });
    expect(within(dialog).getByText(/每做完一个番茄 \+3 小鱼干/)).toBeTruthy();
  });
});

describe('install', () => {
  it('shows the steps for this browser and the address to share', async () => {
    const user = userEvent.setup();
    db = renderApp('/').db;
    // The sidebar button (the phone header has an icon one with the same name).
    await user.click((await screen.findAllByRole('button', { name: '安装到电脑 / 手机' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: '把 Meowmentum 装成应用' });
    expect(within(dialog).getByRole('heading', { name: '安装步骤' })).toBeTruthy();
    expect(within(dialog).getAllByRole('listitem').length).toBeGreaterThan(1);
    expect(within(dialog).getByText(`${window.location.origin}/`)).toBeTruthy();
  });
});
