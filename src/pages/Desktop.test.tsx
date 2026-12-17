// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MeowmentumDB } from '../db/db';
import { renderApp } from '../test/renderApp';

// The Windows app's preload script puts this on window before the page runs.
const bridge = vi.hoisted(() => {
  let openAtLogin = false;
  const value = {
    getOpenAtLogin: async () => openAtLogin,
    setOpenAtLogin: async (on: boolean) => {
      openAtLogin = on;
      return openAtLogin;
    },
  };
  (window as Window & { meowmentumDesktop?: unknown }).meowmentumDesktop = value;
  return value;
});

let db: MeowmentumDB | undefined;

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});

afterEach(async () => {
  cleanup();
  await db?.delete();
  db = undefined;
});

describe('Windows app', () => {
  it('offers a real open-at-login switch instead of the manual steps', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(bridge, 'setOpenAtLogin');
    const app = renderApp('/settings#app');
    db = app.db;

    expect(await screen.findByText('已经装成应用了。')).toBeTruthy();
    const toggle = await screen.findByRole('switch', { name: '开机时自动打开' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('开机自动打开')).toBeNull();

    await user.click(toggle);
    expect(spy).toHaveBeenCalledWith(true);
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));

    // Its data lives in the app's own folder: no browser storage switch.
    expect(screen.getByText(/Windows 版自己的文件夹/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '开启持久存储' })).toBeNull();
  });

  it('shares the public website, not its own app:// address', async () => {
    const user = userEvent.setup();
    const app = renderApp('/settings#app');
    db = app.db;

    await user.click(await screen.findByRole('button', { name: /安装说明/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('https://pleasure1347.github.io/meowmentum/')).toBeTruthy();
    expect(within(dialog).queryByText('Windows 安装包（可选）')).toBeNull();
  });
});
