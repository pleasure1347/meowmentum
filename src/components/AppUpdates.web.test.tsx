// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpdateStore } from '../lib/updates';
import { I18nProvider } from '../i18n';
import { AppUpdates } from './AppUpdates';
import { ToastProvider } from './ui/Toast';

/** The website / home-screen app: the service worker's "new version waiting" becomes the same toast. */
const sw = vi.hoisted(() => ({ needRefresh: false, update: vi.fn(async (_reload?: boolean) => undefined) }));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: sw.update,
  }),
}));

beforeAll(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterEach(() => cleanup());
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  sw.needRefresh = false;
  sw.update.mockClear();
});
afterEach(() => vi.useRealTimers());

function renderUpdates(store: UpdateStore) {
  return render(
    <I18nProvider>
      <ToastProvider>
        <AppUpdates store={store} />
      </ToastProvider>
    </I18nProvider>,
  );
}

describe('AppUpdates on the web', () => {
  it('checks on opening and every hour', () => {
    const store = new UpdateStore({ online: () => true });
    const check = vi.spyOn(store, 'check');
    renderUpdates(store);
    expect(check).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(60 * 60 * 1000));
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('checks when the page becomes visible again', () => {
    const store = new UpdateStore({ online: () => true });
    const check = vi.spyOn(store, 'check');
    renderUpdates(store);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('a waiting service worker shows 有新版本可用; 更新 reloads into it', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    sw.needRefresh = true;
    const store = new UpdateStore({ online: () => true });
    store.setSource({ check: async () => 'latest', apply: () => void sw.update(true), subscribe: () => () => undefined });
    renderUpdates(store);
    expect(await screen.findByText('有新版本可用')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '更新' }));
    expect(sw.update).toHaveBeenCalledWith(true);
  });
});
