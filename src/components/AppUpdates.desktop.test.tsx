// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { UpdateNews } from '../lib/updates';

/**
 * The Windows app's side (the page): AppUpdates connects the bridge from
 * desktop/preload.cjs, checks on opening and on coming back, and offers a
 * ready version in a toast; only pressing 更新 installs it.
 */
const bridge = vi.hoisted(() => {
  const state = { listener: (_news: UpdateNews) => undefined as void };
  const updates = {
    check: vi.fn(async () => 'downloading' as const),
    install: vi.fn(async () => true),
    onStatus: vi.fn((listener: (news: UpdateNews) => void) => {
      state.listener = listener;
      return () => undefined;
    }),
  };
  (window as unknown as { meowmentumDesktop: unknown }).meowmentumDesktop = {
    getOpenAtLogin: async () => false,
    setOpenAtLogin: async (on: boolean) => on,
    updates,
  };
  return { updates, push: (news: UpdateNews) => state.listener(news) };
});

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => {
    throw new Error('the Windows app has no service worker');
  },
}));

const { AppUpdates } = await import('./AppUpdates');
const { UpdateStore } = await import('../lib/updates');
const { ToastProvider } = await import('./ui/Toast');
const { I18nProvider } = await import('../i18n');

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterEach(() => cleanup());

function renderUpdates(now: () => number) {
  const store = new UpdateStore({ online: () => true, now });
  render(
    <I18nProvider>
      <ToastProvider>
        <AppUpdates store={store} />
      </ToastProvider>
    </I18nProvider>,
  );
  return store;
}

describe('AppUpdates in the Windows app', () => {
  it('checks on opening, offers the downloaded version, and installs only when 更新 is pressed', async () => {
    const user = userEvent.setup();
    const store = renderUpdates(() => 10_000_000);
    expect(bridge.updates.check).toHaveBeenCalledOnce();
    await act(async () => undefined);
    expect(store.getState().status).toBe('downloading');

    act(() => bridge.push({ status: 'ready' }));
    expect(await screen.findByText('有新版本可用')).toBeTruthy();
    expect(bridge.updates.install).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: '更新' }));
    expect(bridge.updates.install).toHaveBeenCalledOnce();
  });

  it('checks again when the app comes back to the front, at most every 5 minutes', async () => {
    let now = 50_000_000;
    bridge.updates.check.mockClear();
    bridge.updates.check.mockResolvedValue('latest' as never);
    renderUpdates(() => now);
    expect(bridge.updates.check).toHaveBeenCalledTimes(1);
    await act(async () => undefined);
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(bridge.updates.check).toHaveBeenCalledTimes(1);
    now += 5 * 60 * 1000;
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(bridge.updates.check).toHaveBeenCalledTimes(2);
  });
});
